// SPDX-License-Identifier: Apache-2.0
use std::{alloc::{alloc_zeroed,dealloc,Layout},slice,collections::HashMap};
const LIMIT:usize=64*1024*1024;
#[no_mangle] pub extern "C" fn hdi_text_abi()->u32{1}
#[no_mangle] pub extern "C" fn hdi_alloc(n:usize)->*mut u8{
 if n==0||n>LIMIT{return std::ptr::null_mut()}
 unsafe{alloc_zeroed(Layout::from_size_align(n,8).unwrap())}
}
#[no_mangle] pub unsafe extern "C" fn hdi_free(p:*mut u8,n:usize){
 if !p.is_null()&&n>0&&n<=LIMIT{dealloc(p,Layout::from_size_align(n,8).unwrap())}
}
fn ws(x:u16)->bool{matches!(x,9..=13|32|0xa0|0x1680|0x2000..=0x200a|0x2028|0x2029|0x202f|0x205f|0x3000|0xfeff)}
fn trim(mut s:&[u16])->&[u16]{while s.first().is_some_and(|&x|ws(x)){s=&s[1..]}while s.last().is_some_and(|&x|ws(x)){s=&s[..s.len()-1]}s}
fn digit(x:u16)->Option<u32>{match x{48..=57=>Some((x-48) as u32),0xff10..=0xff19=>Some((x-0xff10) as u32),_=>None}}
fn number(s:&[u16],spaces:bool)->Option<u32>{
 let s=trim(s);let (mut n,mut k)=(0,0);
 for &x in s{if let Some(d)=digit(x){n=n*10+d;k+=1;if k>5{return None}}else if !spaces||!ws(x){return None}}
 if k==0{None}else{Some(n)}
}
fn dash(x:u16)->bool{matches!(x,45|0xff0d|0x2015|0x30fc|0x2010|0x2212|0x2013|0x2014|0xff70|0x4e00|0x2500|0x2501)}
fn classify(raw:&[u16])->[u32;3]{
 let s=trim(raw);if s.is_empty(){return [0;3]}
 let start=s.iter().take_while(|&&x|dash(x)).count();let end=s.iter().rev().take_while(|&&x|dash(x)).count();
 if start>0&&end>0&&start+end<s.len(){if let Some(n)=number(&s[start..s.len()-end],true){return [1,n,0]}}
 if let Some(i)=s.iter().position(|&x|x==47||x==0xff0f){if let (Some(n),Some(t))=(number(&s[..i],false),number(&s[i+1..],false)){if n>=1&&n<=t{return [2,n,t]}}}
 if matches!(s[0],80|112){
  let mut i=1;if s.get(1..4)==Some(&[97,103,101]){i=4}if s.get(i)==Some(&46){i+=1}
  if let Some(n)=number(&s[i..],false){return [3,n,0]}
 }
 for suffix in [&[0x30da,0x30fc,0x30b8][..],&[0x9801][..]]{
  if s.ends_with(suffix){if let Some(n)=number(&s[..s.len()-suffix.len()],false){return [3,n,0]}}
 }
 if s.len()>=2&&matches!(s[0],40|0xff08)&&matches!(s[s.len()-1],41|0xff09){
  if let Some(n)=number(&s[1..s.len()-1],false){return [4,n,0]}
 }
 if let Some(n)=number(s,false){return [5,n,0]}[0;3]
}
fn bounds_ok(b:&[u32],n:usize)->bool{b.first()==Some(&0)&&b.last().copied()==Some(n as u32)&&b.windows(2).all(|w|w[0]<=w[1])}
#[no_mangle] pub unsafe extern "C" fn hdi_markers(t:*const u16,n:usize,b:*const u32,k:usize,o:*mut u32)->u32{
 if n>LIMIT/2||k>LIMIT/12||k==0{return 0}
 let text=slice::from_raw_parts(t,n);let bounds=slice::from_raw_parts(b,k+1);if !bounds_ok(bounds,n){return 0}
 let out=slice::from_raw_parts_mut(o,k*3);
 for i in 0..k{out[i*3..i*3+3].copy_from_slice(&classify(&text[bounds[i] as usize..bounds[i+1] as usize]));}1
}
// Each rule uses exactly the JS indexOf non-overlap policy independently.
// UTF-16 offsets are preserved even for surrogate pairs and malformed UTF-16.
#[no_mangle] pub unsafe extern "C" fn hdi_literals(t:*const u16,n:usize,p:*const u16,m:usize,b:*const u32,k:usize,o:*mut u32,cap:usize)->i32{
 if n>LIMIT/2||m>LIMIT/2||k>4096||cap>LIMIT/8||k==0{return -1}
 let text=slice::from_raw_parts(t,n);let pats=slice::from_raw_parts(p,m);let bounds=slice::from_raw_parts(b,k+1);
 if !bounds_ok(bounds,m)||bounds.windows(2).any(|w|w[0]==w[1]){return -1}
 let mut map:HashMap<u16,Vec<usize>>=HashMap::new();let mut ends=vec![0usize;k];
 for j in 0..k{map.entry(pats[bounds[j] as usize]).or_default().push(j)}
 let out=slice::from_raw_parts_mut(o,cap*2);let mut count=0;
 for i in 0..n{if let Some(ids)=map.get(&text[i]){for &j in ids{
  let pat=&pats[bounds[j] as usize..bounds[j+1] as usize];
  if i>=ends[j]&&text[i..].starts_with(pat){if count==cap{return -2}out[count*2]=j as u32;out[count*2+1]=i as u32;count+=1;ends[j]=i+pat.len();}
 }}}
 count as i32
}
#[no_mangle] pub unsafe extern "C" fn hdi_crc32(p:*const u8,n:usize)->u32{
 if n>LIMIT{return 0}
 let mut tab=[0u32;256];for (i,v) in tab.iter_mut().enumerate(){let mut x=i as u32;for _ in 0..8{x=if x&1!=0{0xedb88320^(x>>1)}else{x>>1}}*v=x}
 let mut c=0xffffffffu32;for &b in slice::from_raw_parts(p,n){c=tab[((c^(b as u32))&255)as usize]^(c>>8)}c^0xffffffff
}

// Gregorian calendar. JS supplies 2000 for a yearless date to allow Feb 29.
// 0..6 = Sunday..Saturday, 7 = impossible date.
#[no_mangle]
pub extern "C" fn hdi_weekday(year: u32, month: u32, day: u32) -> u32 {
    if !(1..=9999).contains(&year) || !(1..=12).contains(&month) { return 7; }
    let leap = year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
    let days = match month {
        2 => 28 + leap as u32,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    };
    if day == 0 || day > days { return 7; }
    let prior = year - 1;
    let before = [0,31,59,90,120,151,181,212,243,273,304,334][month as usize - 1];
    (prior + prior/4 - prior/100 + prior/400 + before
        + (leap && month > 2) as u32 + day) % 7
}

// Only normalized digit/separator tokens from E09. No floating point conversion.
// 0 = valid, 1 = manual review, 2 = can suggest regrouping without changing digits.
// Safety: p references n initialized bytes allocated by the caller in WASM memory.
#[no_mangle]
pub unsafe extern "C" fn hdi_number_check(p: *const u8, n: usize) -> u32 {
    if p.is_null() || n == 0 || n > LIMIT { return 1; }
    let mut width = 0;
    let mut comma = false;
    let mut decimal = false;
    let mut bad = false;
    for &b in slice::from_raw_parts(p, n) {
        match b {
            b'0'..=b'9' => width += 1,
            b',' | b'.' if width > 0 && !decimal => {
                bad |= if comma { width != 3 } else { b == b',' && width > 3 };
                comma |= b == b',';
                decimal = b == b'.';
                width = 0;
            }
            _ => return 1,
        }
    }
    if width == 0 { return 1; }
    if bad || (comma && !decimal && width != 3) {
        if decimal { 1 } else { 2 }
    } else { 0 }
}
