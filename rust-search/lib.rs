// SPDX-License-Identifier: Apache-2.0
// Stable v1 ABI for the existing HDI UTF-16 candidate index.
use std::{alloc::{alloc_zeroed,dealloc,Layout},slice};
const LIMIT:usize=64*1024*1024;
#[no_mangle] pub extern "C" fn hdi_abi()->u32{1}
#[no_mangle] pub extern "C" fn hdi_alloc(n:usize)->*mut u8{
 if n==0||n>LIMIT{return std::ptr::null_mut()}
 unsafe{alloc_zeroed(Layout::from_size_align(n,8).unwrap())}
}
#[no_mangle] pub unsafe extern "C" fn hdi_free(p:*mut u8,n:usize){
 if !p.is_null()&&n>0&&n<=LIMIT{dealloc(p,Layout::from_size_align(n,8).unwrap())}
}
fn hash(a:u16,b:Option<u16>)->usize{
 let mut h=((if b.is_some(){0x85eb_u32}else{0x9e37})^a as u32).wrapping_mul(0x45d9f3b);
 if let Some(b)=b{h=(h^b as u32).wrapping_mul(0x119de1f3)}
 ((h^(h>>16))&65535) as usize
}
// Input: contiguous bitmaps per gram and number of grams per query term.
#[no_mangle] pub unsafe extern "C" fn hdi_select(stride:usize,p:*const u8,n:usize,l:*const u32,k:usize,o:*mut u8,or_mode:u32)->u32{
 if stride==0||stride>LIMIT||n>LIMIT||k==0||k>LIMIT/4{return 0}
 let lens=slice::from_raw_parts(l,k);
 let total=match lens.iter().try_fold(0usize,|a,&b|a.checked_add(b as usize)){Some(x)=>x,None=>return 0};
 if total.checked_mul(stride)!=Some(n){return 0}
 let inp=slice::from_raw_parts(p,n);let out=slice::from_raw_parts_mut(o,stride);
 out.fill(if or_mode==1{0}else{255});
 let mut offset=0;
 for &len in lens {
   let mut temp=vec![255u8;stride];
   for _ in 0..len{for (a,b) in temp.iter_mut().zip(&inp[offset..offset+stride]){*a&=*b}offset+=stride;}
   for (a,b) in out.iter_mut().zip(temp){if or_mode==1{*a|=b}else{*a&=b}}
 }
 1
}
#[no_mangle] pub unsafe extern "C" fn hdi_build(t:*const u16,n:usize,offsets:*const u32,count:usize,b:*mut u8,size:usize,f:*mut u32)->u32{
 if count==0||count>LIMIT/4||n>LIMIT/2||size>LIMIT{return 0}
 let stride=(count+7)/8;
 if stride.checked_mul(65536)!=Some(size){return 0}
 let text=slice::from_raw_parts(t,n);
 let bounds=slice::from_raw_parts(offsets,count+1);
 if bounds[0]!=0||bounds[count] as usize!=n||bounds.windows(2).any(|w|w[0]>w[1]){return 0}
 let bits=slice::from_raw_parts_mut(b,size);let freq=slice::from_raw_parts_mut(f,65536);
 bits.fill(0);freq.fill(0);
 let mut seen=vec![0u32;65536];
 for i in 0..count{
  let row=&text[bounds[i] as usize..bounds[i+1] as usize];
  let epoch=i as u32+1;
  let mut mark=|g:usize|{if seen[g]!=epoch{seen[g]=epoch;bits[g*stride+i/8]|=1<<(i%8);freq[g]+=1;}};
  for (j,&a) in row.iter().enumerate(){mark(hash(a,None));if let Some(&c)=row.get(j+1){mark(hash(a,Some(c)))}}
 }
 1
}
