// SPDX-License-Identifier: Apache-2.0
import {rustInputCrc} from './rust-text.mjs?v=2';
const table=new Uint32Array(256);
for(let i=0;i<256;i++){let x=i;for(let k=0;k<8;k++)x=x&1?0xedb88320^(x>>>1):x>>>1;table[i]=x>>>0;}
export function inputCrc32(bytes){
 const accelerated=rustInputCrc(bytes);
 if(accelerated!==null)return accelerated;
 let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0;
}
export function verifyWordBody(bytes,expected){
 if(!(bytes instanceof Uint8Array)||!Number.isInteger(expected)||expected<0||expected>0xffffffff||inputCrc32(bytes)!==expected)throw Error('Word本文のCRCが一致しません。破損していない原本を用意してください。');
 return bytes;
}
