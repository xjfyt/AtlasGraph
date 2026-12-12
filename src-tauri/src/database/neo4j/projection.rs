//! neo4rs 只公开 Row 的无序键集合，且空结果没有 Row。提取显式 RETURN
//! 的列名作为提示，绝不改写或重放查询。非空结果还要与真实键集合核对。
use std::collections::HashSet;

struct Token<'a> {
    start: usize,
    text: &'a str,
}

fn word(c: char) -> bool {
    c == '_' || c.is_alphanumeric()
}

// 只关心最外层的词、符号和完整括号组。子查询、列表、字符串中的
// RETURN、AS、逗号等不会被当作投影的分隔符。
fn top_level(query: &str) -> Option<Vec<Token<'_>>> {
    let mut chars = query.char_indices().peekable();
    let mut tokens = Vec::new();
    let mut depth = 0usize;
    let mut start = 0;
    while let Some((pos, c)) = chars.next() {
        if depth == 0 {
            start = pos;
        }
        match c {
            '/' if chars.next_if(|(_, ch)| *ch == '/').is_some() => {
                chars.find(|(_, ch)| matches!(ch, '\n' | '\r'));
                continue;
            }
            '/' if chars.next_if(|(_, ch)| *ch == '*').is_some() => {
                loop {
                    let (_, ch) = chars.next()?;
                    if ch == '*' && chars.next_if(|(_, ch)| *ch == '/').is_some() {
                        break;
                    }
                }
                continue;
            }
            '\'' | '"' | '`' => loop {
                let (_, ch) = chars.next()?;
                if ch == '\\' && c != '`' {
                    chars.next()?;
                } else if ch == c && chars.next_if(|(_, ch)| *ch == c).is_none() {
                    break;
                }
            },
            '(' | '[' | '{' => depth += 1,
            ')' | ']' | '}' => depth = depth.checked_sub(1)?,
            c if c.is_whitespace() => continue,
            c if word(c) => while chars.next_if(|(_, ch)| word(*ch)).is_some() {},
            _ => (),
        }
        if depth == 0 {
            let end = chars.peek().map_or(query.len(), |(i, _)| *i);
            tokens.push(Token {
                start,
                text: &query[start..end],
            });
        }
    }
    (depth == 0).then_some(tokens)
}

fn identifier(text: &str) -> Option<String> {
    let name = text.strip_prefix('`')?.strip_suffix('`')?;
    (!name.contains('\\')).then(|| name.replace("``", "`"))
}

fn name(query: &str, item: &[Token<'_>]) -> Option<String> {
    let last = item.last()?;
    if item.len() == 1 || matches!(item, [.., a, _] if a.text.eq_ignore_ascii_case("as")) {
        return if last.text.starts_with('`') {
            identifier(last.text)
        } else {
            last.text.chars().all(word).then(|| last.text.to_owned())
        };
    }
    // 仅推断未起别名的属性和函数，例如 n.name、count(*)。
    let property = matches!(item, [_, dot, _] if dot.text == ".");
    let function =
        matches!(item, [func, args] if func.text.chars().all(word) && args.text.starts_with('('));
    (property || function).then(|| query[item[0].start..last.start + last.text.len()].to_owned())
}

pub(super) fn columns(query: &str) -> Option<Vec<String>> {
    let tokens = top_level(query)?;
    let mut begin = None;
    let mut names = Vec::new();
    for (i, token) in tokens.iter().enumerate() {
        let text = token.text;
        if i > 0 && (tokens[i - 1].text == "." || tokens[i - 1].text.eq_ignore_ascii_case("as")) {
            continue;
        }
        let Some(start) = begin else {
            if text.eq_ignore_ascii_case("explain") {
                return None;
            }
            if text.eq_ignore_ascii_case("return") {
                begin = Some(i + 1);
            }
            continue;
        };
        if i == start && names.is_empty() && text.eq_ignore_ascii_case("distinct") {
            begin = Some(i + 1);
        } else if text == "," {
            names.push(name(query, &tokens[start..i])?);
            begin = Some(i + 1);
        } else if ["order", "limit", "skip", "offset", "union", ";"]
            .iter()
            .any(|keyword| text.eq_ignore_ascii_case(keyword))
        {
            names.push(name(query, &tokens[start..i])?);
            begin = None;
            break;
        }
    }
    if let Some(start) = begin {
        names.push(name(query, &tokens[start..])?);
    }
    let unique: HashSet<_> = names.iter().collect();
    (!names.is_empty() && unique.len() == names.len()).then_some(names)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ignores_quoted_text_comments_and_subqueries() {
        let query = r#"
            // RETURN false AS wrong
            CALL { RETURN 'RETURN, /*' AS value }
            WITH value, {order: [1, 2]} AS n
            ReTuRn DISTINCT n.order, /* skip , */ count(*),
              [v IN n.order | v + 1] AS `排序,列`,
              CASE WHEN value = 'a\'b' THEN 1 ELSE 0 END AS `a``b`
            ORDER BY n.order SKIP 1 LIMIT 0;"#;
        assert_eq!(
            columns(query).unwrap(),
            ["n.order", "count(*)", "排序,列", "a`b"]
        );
    }

    #[test]
    fn union_takes_the_first_projection() {
        assert_eq!(
            columns("RETURN 2 AS z, 1 AS a UNION ALL RETURN 1 AS a, 2 AS z").unwrap(),
            ["z", "a"]
        );
    }

    #[test]
    fn unknown_or_implicit_columns_are_not_invented() {
        for query in [
            "RETURN *",
            "RETURN *, n.x AS x",
            "SHOW DATABASES",
            "CALL db.labels()",
            "CALL { RETURN 1 AS x } CREATE (:Example {n:x})",
            "EXPLAIN RETURN 1 AS x",
            "RETURN n, n",
            "RETURN n AS `unfinished",
            "RETURN 'abc",
            "RETURN (n",
            "RETURN 1 /*",
        ] {
            assert_eq!(columns(query), None, "{query}");
        }
    }
}
