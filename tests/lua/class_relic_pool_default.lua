local Run,D=require('abyss_run'),require('abyss_data')
local vectors=dofile('tests/fixtures/sts1-class-relic-pool-vectors.lua').ironclad.cases
local current=dofile('tests/lua/support/current_class_relic_pool_vectors.lua')
for _,case in ipairs(vectors)do
 local r=Run.new(D,case.seed);current.assertVector(r,case)
end
for _,role in ipairs({'HT','AR','FR','RD'})do
 local r=Run.new(D,'0',{experimental=true,character=role})
 current.assertVector(r,vectors[1])
 assert(r.data.relicSource.character==nil,'original V4 has no newly inferred STS class')
end
assert(#vectors==10);print('CLASS_RELIC_POOL default 10 JVM vectors and four original roles passed')
