-- 회원 목록을 표로 보는 조회용 뷰 (읽기 전용). 오라클 Database Actions → SQL 에서 ADMIN 으로 한 번 실행
-- 보기: SELECT * FROM members_view ORDER BY name;
CREATE OR REPLACE VIEW members_view AS
SELECT t.*
FROM tbg_app.kv, JSON_TABLE(v, '$.members[*]' COLUMNS (
  name         VARCHAR2(80)  PATH '$.name',
  nickname     VARCHAR2(80)  PATH '$.nickname',
  phone        VARCHAR2(20)  PATH '$.phone',
  gender       VARCHAR2(1)   PATH '$.gender',
  coins        NUMBER        PATH '$.coins',
  points       NUMBER        PATH '$.points',
  wins         NUMBER        PATH '$.wins',
  losses       NUMBER        PATH '$.losses',
  draws        NUMBER        PATH '$.draws',
  attend_count NUMBER        PATH '$.attendCount',
  attend_day   VARCHAR2(10)  PATH '$.attendDay',
  id           VARCHAR2(40)  PATH '$.id'
)) t
WHERE k = 'tbg:db'
WITH READ ONLY;
