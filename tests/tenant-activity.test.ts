import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {validateTenantActivity,canTransitionActivity} from '../lib/tenant-activity.ts';

const event={kind:'event',title:'Evento de teste',description:'Descrição de teste',startDate:'2027-01-10',endDate:'2027-01-11'};
test('validates and normalizes a tenant activity',()=>{
  const result=validateTenantActivity({...event,title:'  Evento de teste  ',tenantId:'ignored',role:'owner'});
  assert.deepEqual(result.fields,{kind:'event',title:'Evento de teste',description:'Descrição de teste',startDate:'2027-01-10',endDate:'2027-01-11',deadline:null});
});
test('rejects invalid input, dates and kinds',()=>{
  for(const value of [null,[],{...event,kind:'unknown'},{...event,title:'x'},{...event,endDate:'2027-01-01'},{...event,startDate:'2027-02-30'}])
    assert.equal(validateTenantActivity(value).fields,undefined);
});
test('opportunity requires a deadline',()=>{
  assert.equal(validateTenantActivity({...event,kind:'opportunity'}).fields,undefined);
  assert.equal(validateTenantActivity({...event,kind:'opportunity',deadline:'2027-01-15'}).fields?.deadline,'2027-01-15');
});
test('only forward status transitions are allowed',()=>{
  assert.equal(canTransitionActivity('draft','published'),true);
  assert.equal(canTransitionActivity('draft','cancelled'),true);
  assert.equal(canTransitionActivity('published','cancelled'),true);
  for(const [from,to] of [['cancelled','published'],['published','draft'],['draft','draft'],['unknown','published']])
    assert.equal(canTransitionActivity(from,to),false);
});
