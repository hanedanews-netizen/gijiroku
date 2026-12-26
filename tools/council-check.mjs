import {createInterface} from 'node:readline';
import {identify} from '../assets/council-identity.mjs';
for await(const line of createInterface({input:process.stdin})){
 const row=JSON.parse(line);
 console.log(JSON.stringify(identify({...row,mode:'register',sampleOwner:null})));
}
