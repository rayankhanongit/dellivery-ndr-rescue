import {start} from './agent.js'
const samples=[
['Wakefit','CUSTOMER_NOT_REACHABLE','Mumbai','en','400013'],
['Plum','ADDRESS_ISSUE','Delhi','hinglish','110016'],
['Bewakoof','COD_NOT_READY','Chennai','ta','600020'],
['Mamaearth','CUSTOMER_REFUSED','Bengaluru','hi','560038'],
['boAt','FUTURE_DELIVERY_REQUESTED','Pune','en','411021'],
['Wakefit','ADDRESS_ISSUE','Mumbai','en','400021'],
['Plum','COD_NOT_READY','Delhi','en','110016'],
['Mamaearth','CUSTOMER_NOT_REACHABLE','Chennai','en','600020']]
export const serviceable=async code=>samples.some(s=>s[4]===code)
export function demo(){
return samples.map(([brand,reason_code,city,language,pin],i)=>{
const awb='DEMO'+(10482+i)
const c=start({awb,ndr_id:awb,brand,reason_code,city,language},crypto.randomUUID())
c.samplePin=pin
return c
})
}
