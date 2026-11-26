'use strict';
const fs = require('node:fs');
const path = require('node:path');

const { validateAsset, validateCheck, ID_REGEX } = require('./validation');

function demoData() {
  return {
    assets: [
      {id:'PC-405-012',name:'Компьютер №12',room:'405',building:'Оқу корпусы',inventoryNo:'INV-405-012',
       cpu:'Intel Core i5',systemSerial:'DEMO-SYS-0012',monitor:'Samsung 24″',monitorSerial:'DEMO-MON-0012',
       keyboard:'Logitech K120',keyboardSerial:'DEMO-KB-0012',mouse:'Logitech B100',mouseSerial:'DEMO-MS-0012',
       status:'Жұмыс істейді',notes:'Бұл — үлгі дерек. Нақты сериялық нөмірлерді енгізіңіз.',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()},
      {id:'PC-405-013',name:'Компьютер №13',room:'405',building:'Оқу корпусы',inventoryNo:'INV-405-013',
       cpu:'Intel Core i3',systemSerial:'DEMO-SYS-0013',monitor:'LG 22″',monitorSerial:'DEMO-MON-0013',
       keyboard:'A4Tech',keyboardSerial:'DEMO-KB-0013',mouse:'A4Tech',mouseSerial:'DEMO-MS-0013',
       status:'Жөндеу қажет',notes:'Мысал: пернетақтадағы кейбір пернелер жұмыс істемейді.',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()},
      {id:'PC-307-001',name:'Компьютер №1',room:'307',building:'Оқу корпусы',inventoryNo:'INV-307-001',
       cpu:'AMD Ryzen 5',systemSerial:'DEMO-SYS-0301',monitor:'Dell 24″',monitorSerial:'DEMO-MON-0301',
       keyboard:'HP USB',keyboardSerial:'DEMO-KB-0301',mouse:'HP USB',mouseSerial:'DEMO-MS-0301',
       status:'Жұмыс істейді',notes:'Үлгі деректер.',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}
    ],
    checks: []
  };
}
function makeStore(filename) {
  const dataPath = path.resolve(filename);
  fs.mkdirSync(path.dirname(dataPath), {recursive:true});
  if (!fs.existsSync(dataPath)) {
    fs.writeFileSync(dataPath, JSON.stringify(demoData(), null, 2), {flag:'wx', mode:0o600});
  }
  function read() {
    const result = JSON.parse(fs.readFileSync(dataPath,'utf8'));
    if (!Array.isArray(result.assets) || !Array.isArray(result.checks)) throw new Error('Дерекқор файлы зақымдалған.');
    return result;
  }
  function save(v) {
    const temp = dataPath + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(v, null, 2), {mode:0o600});
    fs.renameSync(temp, dataPath);
  }
  return {
    read,
    list() {return read().assets.sort((a,b)=>a.id.localeCompare(b.id));},
    one(id) {return read().assets.find(a=>a.id===id) || null;},
    checks() {return read().checks.slice().reverse();},
    create(body) {
      const d = read(), item=validateAsset(body);
      if (d.assets.some(a=>a.id===item.id)) throw new Error('Мұндай ID бұрын тіркелген.');
      const now = new Date().toISOString(); d.assets.push({...item,createdAt:now,updatedAt:now}); save(d); return d.assets.at(-1);
    },
    update(id,body) {
      const d=read(), i=d.assets.findIndex(a=>a.id===id); if(i<0) return null;
      const a=validateAsset(body,id); d.assets[i]={...a,createdAt:d.assets[i].createdAt,updatedAt:new Date().toISOString()};
      save(d); return d.assets[i];
    },
    remove(id) {const d=read(), before=d.assets.length; d.assets=d.assets.filter(a=>a.id!==id); if(d.assets.length===before) return false; save(d);return true;},
    addCheck(id,body) {
      const item=validateCheck(body),d=read();if(!d.assets.some(a=>a.id===id)) return null;
      const row={id:`CHK-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,assetId:id,
        ...item,checkedAt:new Date().toISOString()};
      d.checks.push(row);save(d);return row;
    }
  };
}
module.exports = {makeStore, validateAsset, validateCheck, ID_REGEX};
