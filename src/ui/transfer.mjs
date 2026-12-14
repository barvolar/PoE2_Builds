import {buildTransferJson,createBuildTransfer,encodeBuildTransfer,mergeBuildTransfer,stageBuildTransfer,transferInputLimit,transferJsonLimit} from '../import/build-transfer.mjs';

// Call once. All writes are delegated to applyData, after staging and an explicit choice.
export function bindBuildTransfer({getData,validateData,applyData,makeId,parseExternal}){
 const element=(tag,text,className)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(className)e.className=className;return e;};
 const button=(text,id)=>{const b=element('button',text);b.type='button';b.id=id;return b;};
 const field=(text,control)=>{const l=element('label',text);l.append(control);return l;};
 const options=(id,rows)=>{
  const select=element('select');select.id=id;
  select.append(...rows.map(([key,label])=>{const opt=element('option',label);opt.value=key;return opt;}));return select;
 };

 const dialog=element('dialog',null,'build-transfer'), title=element('h2','Перенос билдов');
 dialog.id='buildTransfer';title.id='transferTitle';dialog.setAttribute('aria-labelledby',title.id);
 const header=element('div',null,'transfer-header'), dismiss=button('Закрыть','closeTransfer');
 header.append(title,dismiss);
 const exportPanel=element('div',null,'transfer-panel'), importPanel=element('div',null,'transfer-panel');
 const scope=options('transferScope',[['build','Текущий билд: все версии'],['workspace','Вся рабочая область']]);
 const format=options('transferFormat',[['code','Код для отправки'],['json','JSON']]);
 const scopeHelp=element('p',null,'muted');
 const out=element('textarea');out.id='transferOutput';out.readOnly=true;out.rows=7;out.spellcheck=false;out.setAttribute('aria-label','Данные экспорта');
 const exControls=element('div',null,'transfer-grid');exControls.append(field('Что экспортировать',scope),field('Формат текста',format));
 const exActions=element('div',null,'transfer-actions'), copy=button('Копировать','copyTransfer'), download=button('Скачать JSON','downloadTransfer');
 exActions.append(copy,download);
 exportPanel.append(exControls,scopeHelp,out,exActions);

 const entry=element('textarea');entry.id='transferInput';entry.rows=6;entry.maxLength=transferInputLimit;entry.spellcheck=false;
 entry.placeholder='Код PoE2 Builds, JSON или прямой код PoB2';
 const file=element('input');file.id='transferFile';file.type='file';file.accept='.json,.txt,.xml,application/json,text/plain,application/xml,text/xml';
 const stageButton=button('Проверить импорт','stageTransfer'), stageActions=element('div',null,'transfer-actions');
 stageActions.append(stageButton);
 const summary=element('div',null,'transfer-review');summary.id='transferSummary';summary.hidden=true;summary.setAttribute('aria-live','polite');
 const decision=element('div',null,'transfer-actions'), add=button('Добавить копии','addTransfer');
 add.className='transfer-primary';decision.append(add);decision.hidden=true;
 const replaceBox=element('details'),replaceSummary=element('summary','Восстановление с заменой'),replace=button('Заменить рабочую область…','replaceTransfer');
 replaceBox.hidden=true;replaceBox.append(replaceSummary,element('p','Эта операция заменит текущие билды и общую библиотеку. Чтобы сохранить их, нажми «Добавить копии».','muted'),replace);
 importPanel.append(field('Вставь код, JSON или XML',entry),field('Или открой файл JSON, TXT или XML',file),stageActions,summary,decision,replaceBox);

 const status=element('p',null,'transfer-status');status.id='transferStatus';status.setAttribute('role','status');
 dialog.append(header,exportPanel,importPanel,status);document.body.append(dialog);

 let payload=null, staged=null, revision=0, busy=false, applying=false;
 const report=(text='',isError=false)=>{status.textContent=text;status.classList.toggle('warn',isError);};
 function setBusy(value){
  busy=value;dialog.toggleAttribute('aria-busy',value);
  [add,replace,stageButton,copy,download].forEach(b=>b.disabled=value);
 }
 function resetStage(){
  staged=null;summary.replaceChildren();summary.hidden=true;decision.hidden=true;replaceBox.hidden=true;replaceBox.open=false;
 }
 dismiss.onclick=()=>{if(!applying)dialog.close();};
 dialog.addEventListener('cancel',e=>{if(applying)e.preventDefault();});
 dialog.addEventListener('close',()=>{revision++;payload=null;staged=null;});
 const open=(mode)=>{
  revision++;payload=null;resetStage();report();setBusy(false);
  exportPanel.hidden=mode!=='export';importPanel.hidden=mode!=='import';
  title.textContent=mode==='export'?'Экспорт билдов':'Импорт билдов';
  if(!dialog.open)dialog.showModal();
 };

 async function showExport(){
  const rev=++revision;out.value='';payload=null;report();setBusy(true);
  try{
   const next=createBuildTransfer(validateData(getData()),{scope:scope.value});
   payload=next;
   scopeHelp.textContent=scope.value==='build'
    ?'Все версии выбранного билда и общие альтернативы для использованных ячеек.'
    :'Все билды, версии и общая библиотека. Подходит для резервной копии.';
   const value=format.value==='code'?await encodeBuildTransfer(next):buildTransferJson(next);
   if(rev===revision&&dialog.open)out.value=value;
  }catch(e){if(rev===revision)report(e.message||'Не удалось подготовить экспорт',true);}
  finally{if(rev===revision)setBusy(false);}
 }
 scope.onchange=format.onchange=showExport;
 copy.onclick=async()=>{
  if(!out.value)return;
  try{await navigator.clipboard.writeText(out.value);report('Скопировано.');}
  catch{out.focus();out.select();report('Выделено. Нажми Ctrl+C или ⌘C, чтобы скопировать.');}
 };
 download.onclick=()=>{
  if(!payload)return;
  try{
   const url=URL.createObjectURL(new Blob([buildTransferJson(payload)],{type:'application/json'}));
   const link=element('a');link.href=url;link.download=payload.scope==='workspace'?'poe2-builds-backup.json':'poe2-build.json';
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }catch(e){report(e.message,true);}
 };

 async function inspectImport(){
  const rev=++revision;resetStage();report();setBusy(true);
  try{
   const candidate=await stageBuildTransfer(entry.value,{validateData,parseExternal});
   if(rev!==revision||!dialog.open)return;
   staged=candidate;
   const source=candidate.scope==='external'?'Код PoB2':candidate.scope==='workspace'?'Резервная копия':candidate.scope==='legacy'?'Прежний JSON':'Билд PoE2 Builds';
   const list=element('ul');
   for(const name of candidate.names.slice(0,8))list.append(element('li',name));
   if(candidate.names.length>8)list.append(element('li','Ещё '+(candidate.names.length-8)));
   summary.replaceChildren(
    element('h3',source),
    element('p','Билдов: '+candidate.groupCount+' · версий: '+candidate.versionCount+' · альтернатив: '+candidate.alternativeCount),
    list,element('p',candidate.scope==='external'?'Это предварительный просмотр распознанных данных PoB2. Текущие билды пока не изменены.':'Экипировка, комплекты умений и пассивки переносятся вместе с версиями. Текущие билды пока не изменены.','muted')
   );
   if(candidate.recoveredCount)summary.append(element('p','Записей в архиве снятой экипировки: '+candidate.recoveredCount));
   for(const warning of candidate.warnings)summary.append(element('p',warning,'warn'));
   summary.hidden=false;decision.hidden=false;replaceBox.hidden=!['workspace','legacy'].includes(candidate.scope);
   setBusy(false);add.focus({preventScroll:true});
  }catch(e){if(rev===revision)report(e.message||'Не удалось прочитать билд',true);}
  finally{if(rev===revision)setBusy(false);}
 }
 stageButton.onclick=()=>{if(!busy)inspectImport();};
 entry.oninput=()=>{revision++;resetStage();report();setBusy(false);};
 file.onchange=async()=>{
  const selected=file.files[0];file.value='';if(!selected)return;
  const rev=++revision;resetStage();report();setBusy(true);
  try{
   if(selected.size>transferInputLimit||/\.json$/i.test(selected.name)&&selected.size>transferJsonLimit)throw Error('Файл билда превышает лимит размера');
   const value=await selected.text();if(rev!==revision||!dialog.open)return;
   entry.value=value;await inspectImport();
  }catch(e){if(rev===revision)report(e.message||'Файл не прочитан',true);}
  finally{if(rev===revision)setBusy(false);}
 };

 async function save(candidate,mode){
  if(applying||busy||staged!==candidate)return;
  if(mode==='restore'&&!window.confirm('Заменить все текущие билды и общую библиотеку этой копией?'))return;
  try{
   setBusy(true);applying=true;
   const data=mode==='restore'?validateData(candidate.workspace):mergeBuildTransfer(getData(),candidate,{validateData,makeId});
   await applyData(data);
   dialog.close();
  }catch(e){report(e.message||'Импорт не сохранён',true);}
  finally{applying=false;setBusy(false);}
 }
 add.onclick=()=>{if(staged)save(staged,'add');};
 replace.onclick=()=>{if(staged)save(staged,'restore');};

 return {
  openExport(){if(applying)return;open('export');showExport();scope.focus();},
  openImport(){if(applying)return;open('import');entry.value='';entry.focus();}
 };
}
