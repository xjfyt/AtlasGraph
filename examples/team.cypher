MERGE (a:Person {code:'atlas-p1'}) SET a.name='林夏', a.role='数据工程师'
MERGE (b:Person {code:'atlas-p2'}) SET b.name='周明', b.role='后端工程师'
MERGE (c:Person {code:'atlas-p3'}) SET c.name='许溪', c.role='运维工程师'
MERGE (x:Project {code:'atlas-x'}) SET x.name='星图'
MERGE (y:Project {code:'atlas-y'}) SET y.name='灯塔'
MERGE (t:Team {code:'atlas-t'}) SET t.name='图谱组'
MERGE (s:Skill {code:'atlas-s1'}) SET s.name='Cypher'
MERGE (p:Skill {code:'atlas-s2'}) SET p.name='Python'
MERGE (d:Skill {code:'atlas-s3'}) SET d.name='Docker'
MERGE (a)-[:MEMBER_OF]->(t)
MERGE (b)-[:MEMBER_OF]->(t)
MERGE (c)-[:MEMBER_OF]->(t)
MERGE (a)-[r:WORKS_ON]->(x) SET r.since=2024
MERGE (b)-[:WORKS_ON]->(x)
MERGE (b)-[:WORKS_ON]->(y)
MERGE (c)-[:WORKS_ON]->(y)
MERGE (a)-[:KNOWS]->(s)
MERGE (b)-[:KNOWS]->(p)
MERGE (c)-[:KNOWS]->(d)
MERGE (x)-[:USES]->(s)
MERGE (y)-[:USES]->(d);
