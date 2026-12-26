import test from 'node:test';
import assert from 'node:assert/strict';
import {splitSpeeches,inspectSpeakers} from '../assets/demo-speakers.mjs';
for(const [code,h,name,body] of [
 ['47328','○村長 比嘉麻乃','比嘉麻乃',' それでは'],
 ['47328','○副村長 新垣 正','新垣正',' お答えします。'],
 ['47328','○産業振興課長兼農業委員会事務局長 仲村武\n宏','仲村武宏',' お答えします。'],
 ['47328','○１４番 新垣善功議員','新垣善功',' この新しい農業委員\n会について'],
 ['46490','○1 番  \n久保議員','久保',' \nはい。'],
 ['46490','○10 番  \n水口議長','水口',' \nそれでは、'],
 ['11341','〇議長\n吉野正浩議員','吉野正浩','\n皆さん\nおはようございます。'],
 ['11341','〇５番阿部弘明委員','阿部弘明','\nはい。'],
 ['40205','○６番 兼本芳雄','兼本芳雄',' \n委員会で'],
 ['36401','○議長【佐藤道昭君】','佐藤道昭君','  異議なし'],
 ['01520','議  長 西 澤 裕 之 君','西澤裕之',' \nこれより'],
 ['29343','議長（辰己圭一）','辰己圭一',' 皆さん'],
 ['20543','○議 長（梨本 進議員）','梨本進議員',' こんにちは'],
 ['99999','○議長（山田\n太郎君）','山田太郎君',' 皆さん'],
 ['99999','○２番\n山田議員','山田','\n質問します。']
]){
 test(code+' '+h,()=>{
  const raw=h+body+'\n○議長（次郎） 休憩します。',o={council:code,pdf:true};
  const parsed=splitSpeeches(raw,o),x=parsed.blocks[0];
  assert.equal(x.name,name);assert.equal(raw.slice(x.start,x.headerEnd),h);
  assert.equal(raw.slice(x.headerEnd,x.end),body+'\n');
  assert.equal(inspectSpeakers(raw,o,parsed).issues.length,0);
 });
}
test('unconfirmed names and calls to other speakers stay in source',()=>{
 const s='○議長 山田太郎 ただいまより';
 assert.equal(inspectSpeakers(s).issues.length,1);
 assert.equal(splitSpeeches(s).blocks[0].name,'');
 assert.equal(splitSpeeches('○議長\n教育部長\n○教育部長\n答弁します。').blocks[0].name,'');
 assert.equal(splitSpeeches('○議長\n（異議なし）').blocks[0].name,'');
 assert.equal(splitSpeeches('○会議録署名議員\n佐藤議員').speechCount,0);
 assert.equal(splitSpeeches('○議長（伊佐則勝）　氏名').blocks[0].name,'伊佐則勝');
});
test('unmarked captions are limited to verified layouts',()=>{
 for(const [council,s] of [['32202','小川委員長'],['01520','西澤議長'],['29441','上滝議長']]){
  const text=s+'\nただいまから開きます。';
  assert.equal(splitSpeeches(text,{council}).speechCount,1);
  assert.equal(splitSpeeches(text).speechCount,0);
 }
});
