-- The rating bands of `pipeline/crates/core/src/elo.rs::elo_bucket`. A NULL rating stays NULL.
{% macro elo_bucket(elo) -%}
case
    when {{ elo }} is null then null
    when {{ elo }} < 1000 then '<1000'
    when {{ elo }} < 1200 then '1000-1199'
    when {{ elo }} < 1400 then '1200-1399'
    when {{ elo }} < 1650 then '1400-1649'
    when {{ elo }} < 1800 then '1650-1799'
    when {{ elo }} < 2000 then '1800-1999'
    when {{ elo }} < 2200 then '2000-2199'
    when {{ elo }} < 2500 then '2200-2499'
    else '2500+'
end
{%- endmacro %}
