import {inspectDate} from '../assets/meeting-date.mjs'
import {createInterface} from 'node:readline'
for await (const line of createInterface({input:process.stdin})){
 if(line.trim())console.log(JSON.stringify(inspectDate(JSON.parse(line))))
}
