import {test} from 'node:test'
import assert from 'node:assert/strict'
import {progress} from '../src/progress.ts'
const path=[[0,0],[0.01,0],[0.01,0.01]]
const steps=[{distance:1100},{distance:1100},{distance:0}]
test('guidage, virage et écart de route',()=>{
 const first=progress(path,[0.005,0],steps)
 assert.ok(Math.abs(first.next-550)<1)
 assert.equal(progress(path,[0.01,0.003],steps).index,1)
 assert.ok(progress(path,[0.004,0.002],steps).gap>55)
 assert.equal(progress(path,path[2],steps).fraction,1)
})
