{{ config(materialized='view') }}

-- The average rating of each match. Win rates per rating band use this and not the rating of the
-- player: the higher-rated player of a pair wins more often, so bands of the player's own rating
-- average far from 50% (57.8% at 2200+ in the week of 2026-12-13), and A-vs-B does not mirror
-- B-vs-A. A match with one unrated player has no average.

select
    match_id,
    case when count(elo) = count(*) then avg(elo) end as elo
from match_players
group by match_id
