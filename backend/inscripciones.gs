/**
 * EMAÚS – recepción de inscripciones. No contiene datos de participantes ni ID de Drive.
 * Añadir como archivo Inscripciones.gs al proyecto Apps Script existente de EMAUS_BASE_DATOS.
 * En doGet(e) existente, antes de sus rutas: if (e.parameter.accion === 'inscripciones_estado') return emausRegGet(e);
 * En doPost(e) existente (o crearlo si no existe), antes de sus rutas: if (e.parameter.accion === 'inscripciones_guardar') return emausRegPost(e);
 * No reemplazar otras rutas. Desplegar una nueva versión de la aplicación web existente solo tras probar los módulos actuales.
 * Configurar las propiedades del script en el proyecto privado:
 * EMAUS_REG_SPREADSHEET_ID: ID de EMAUS_BASE_DATOS (privada).
 * EMAUS_REG_RETIRO_EVENT_ID, EMAUS_REG_RETIRO_TITLE, EMAUS_REG_RETIRO_YEAR, EMAUS_REG_RETIRO_OPEN (true/false).
 * EMAUS_REG_ENCUENTRO_EVENT_ID, EMAUS_REG_ENCUENTRO_TITLE, EMAUS_REG_ENCUENTRO_YEAR, EMAUS_REG_ENCUENTRO_OPEN (true/false).
 * Mantener OPEN=false hasta verificar el flujo, el formulario y los permisos.
 */
const REG_TABS={retiro:'INSCRIPCIONES_RETIROS',encuentro:'INSCRIPCIONES_ENCUENTROS'};
const REG_HEADERS=[["Marca temporal","NOMBRE COMPLETO","FECHA DE NACIMIENTO","TELÉFONOS","SACRAMENTOS RECIBIDOS","ES ALERGICO A ALGUN MEDICAMENTO","INDIQUE EL/LOS MEDICAMENTOS AL QUE ES ALERGICO","TOMA ALGUN MEDICAMENTO ESPECIAL","CUAL MEDICAMENTO ESPECIAL TOMA","REQUIERE UNA DIETA ESPECIAL","CUAL DIETA ESPECIAL REQUIERE","DIRECCIÓN COMPLETA","CONTACTOS DE EMERGENCIA","TALLA DE SUETER","QUIEN LE INVITÓ","TIPO DE SANGRE","CEDULA","ACTIVIDAD","AÑO","ID INSCRIPCIÓN","INSCRITO POR","AUTORIZACIÓN DE DATOS"],["Marca temporal","NOMBRE COMPLETO","TELÉFONOS","ACTIVIDAD","AÑO","ID INSCRIPCIÓN","INSCRITO POR","AUTORIZACIÓN DE DATOS"]];
function emausReg_output_(obj){return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON)}
function emausReg_config_(type){
 if(!Object.prototype.hasOwnProperty.call(REG_TABS,type))return null;
 const p=PropertiesService.getScriptProperties(),prefix='EMAUS_REG_'+type.toUpperCase()+'_';
 const eventId=p.getProperty(prefix+'EVENT_ID')||'',title=p.getProperty(prefix+'TITLE')||'',year=p.getProperty(prefix+'YEAR')||'';
 const open=p.getProperty(prefix+'OPEN')==='true'&&/^[A-Za-z0-9_-]{1,80}$/.test(eventId)&&title.length>0&&title.length<=160&&/^20\d{2}$/.test(year)&&Boolean(p.getProperty('EMAUS_REG_SPREADSHEET_ID'));
 return {ok:true,servicio:'emaus-inscripciones-v1',abierta:open,eventId,title,year};
}
function emausRegGet(e){const type=String(e.parameter.actividad||'');if(e.parameter.accion!=='inscripciones_estado')return emausReg_output_({ok:false,message:'Acción no disponible'});return emausReg_output_(emausReg_config_(type)||{ok:false,message:'Actividad no válida'});}
function emausReg_field_(d,k,max,required){const v=d[k];if(typeof v!=='string'){if(required)throw Error('Falta un campo obligatorio');return '';}const t=v.trim();if(t.length>max||(required&&!t))throw Error('Revisa los campos obligatorios');return t;}
function emausReg_safe_(v){return /^[=+\-@\t\r\n]/.test(String(v))?"'"+v:String(v);}
function emausReg_choice_(d,k,options,required){const x=emausReg_field_(d,k,100,required);if(x&&!options.includes(x))throw Error('Selecciona una opción válida');return x}
function emausReg_details_(d,key){const yes=emausReg_choice_(d,key,['Sí','No'],true);return [yes,yes==='Sí'?emausReg_field_(d,key+'Detalle',400,false):'']}
function emausReg_row_(d,c,type){
 const name=emausReg_field_(d,'nombre',150,true),tel=emausReg_field_(d,'telefonos',100,true);
 const who=emausReg_choice_(d,'quien',['Participante','Servidor'],true),by=who==='Servidor'?emausReg_field_(d,'servidor',150,true):'Participante';
 const footer=[c.eventId,c.year,d.requestId,by,'Sí'];
 const stamp=Utilities.formatDate(new Date(),'America/Panama','yyyy-MM-dd HH:mm:ss');
 if(type==='encuentro')return [stamp,name,tel,...footer];
 const birth=emausReg_field_(d,'nacimiento',10,true),today=Utilities.formatDate(new Date(),'America/Panama','yyyy-MM-dd');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(birth)||birth>today||birth<'1900-01-01'||isNaN(new Date(birth).getTime())||new Date(birth).toISOString().slice(0,10)!==birth)throw Error('Fecha de nacimiento no válida');
 const sacr=emausReg_field_(d,'sacramentos',150,true);if((sacr.includes('Ninguno')&&sacr!=='Ninguno')||sacr.split(', ').some(x=>!['Bautismo','Comunión','Confirmación','Matrimonio','Ninguno'].includes(x)))throw Error('Sacramentos no válidos');
 return [stamp,name,birth,tel,sacr,...emausReg_details_(d,'alergia'),...emausReg_details_(d,'medicamento'),...emausReg_details_(d,'dieta'),emausReg_field_(d,'direccion',350,false),emausReg_field_(d,'emergencia',350,false),emausReg_choice_(d,'talla',['S','M','L','XL','XXL','XXXL'],true),emausReg_field_(d,'invitado',150,false),emausReg_choice_(d,'sangre',['A+','A-','B+','B-','AB+','AB-','O+','O-'],false),emausReg_field_(d,'cedula',40,true),...footer];
}
function emausRegPost(e){
 let lock;
 try{
  if(!e.postData||!e.postData.contents||e.postData.contents.length>10000)return emausReg_output_({ok:false,message:'Solicitud no válida'});
  const d=JSON.parse(e.postData.contents),type=d.actividad,c=emausReg_config_(type);
  if(!c||!c.abierta||d.eventId!==c.eventId)return emausReg_output_({ok:false,message:'Inscripciones cerradas'});
  if(d.consentimiento!==true||d.website||typeof d.requestId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(d.requestId))return emausReg_output_({ok:false,message:'Solicitud no válida'});
  let row;
  try{row=emausReg_row_(d,c,type)}catch(err){return emausReg_output_({ok:false,message:err.message})}
  lock=LockService.getScriptLock();
  if(!lock.tryLock(10000))return emausReg_output_({ok:false,message:'Intenta de nuevo'});
  const sheet=SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('EMAUS_REG_SPREADSHEET_ID')).getSheetByName(REG_TABS[type]);
  const headers=REG_HEADERS[type==='retiro'?0:1];
  if(!sheet||sheet.getRange(1,1,1,headers.length).getDisplayValues()[0].some((v,i)=>v!==headers[i]))return emausReg_output_({ok:false,message:'Registro no disponible'});
  const idCol=headers.indexOf('ID INSCRIPCIÓN')+1, eventCol=headers.indexOf('ACTIVIDAD')+1,last=sheet.getLastRow();
  if(last>1){
   const match=sheet.getRange(2,idCol,last-1,1).createTextFinder(d.requestId).matchEntireCell(true).findNext();
   if(match){if(sheet.getRange(match.getRow(),eventCol).getDisplayValue()===c.eventId)return emausReg_output_({ok:true,id:d.requestId});return emausReg_output_({ok:false,message:'Solicitud no válida'});}
  }
  // Límite básico para proteger el historial contra automatizaciones abusivas.
  const cache=CacheService.getScriptCache(),key='reg_'+type+'_'+Utilities.formatDate(new Date(),'GMT','yyyyMMddHHmm'),n=Number(cache.get(key)||0);
  if(n>=20)return emausReg_output_({ok:false,message:'Intenta nuevamente en un minuto'});
  cache.put(key,String(n+1),120);
  if(last>=sheet.getMaxRows())sheet.insertRowsAfter(sheet.getMaxRows(),100);
  const target=sheet.getRange(last+1,1,1,row.length);
  target.setNumberFormat('@').setValues([row.map(emausReg_safe_)]);
  SpreadsheetApp.flush();
  return emausReg_output_({ok:true,id:d.requestId});
 }catch(err){return emausReg_output_({ok:false,message:'No se pudo confirmar la inscripción'});}
 finally{if(lock&&lock.hasLock())lock.releaseLock();}
}
