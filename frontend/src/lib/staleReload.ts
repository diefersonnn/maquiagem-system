/**
 * Logo depois de uma publicação, quem já estava com a página aberta (ou recebeu a página de uma versão e os
 * arquivos de outra) pede arquivos de /_next/static que não existem mais. Sem eles o app fica parado em "Abrindo…".
 *
 * Este script roda antes de tudo, no <head>. Se um arquivo do build falhar enquanto a página abre, ele recarrega
 * a página, que já chega com os nomes da versão nova. Para nunca entrar em ciclo (sem internet, por exemplo), recarrega
 * no máximo RELOAD_LIMIT vezes a cada RELOAD_WINDOW_MS. Depois que a página abriu (OPENING_MS), não recarrega sozinho,
 * para não perder o que está sendo digitado: o aviso de versão nova cuida disso.
 */
export const OPENING_MS = 20_000
export const RELOAD_LIMIT = 2
export const RELOAD_WINDOW_MS = 5 * 60_000
export const RELOAD_KEY = 'blush-recarregou'

export const staleReloadScript = `(function(){
var K=${JSON.stringify(RELOAD_KEY)},L=${RELOAD_LIMIT},W=${RELOAD_WINDOW_MS},O=${OPENING_MS};
function reload(){
  if(performance.now()>O)return;
  try{
    var n=Date.now(),t=JSON.parse(sessionStorage.getItem(K)||'[]').filter(function(x){return n-x<W});
    if(t.length>=L)return;
    t.push(n);sessionStorage.setItem(K,JSON.stringify(t));
  }catch(e){return}
  location.reload();
}
addEventListener('error',function(e){
  var el=e.target,src=el&&el!==window&&(el.src||el.href)||'';
  if(String(src).indexOf('/_next/static/')>=0)reload();
},true);
addEventListener('unhandledrejection',function(e){
  var r=e.reason;
  if(r&&/ChunkLoadError|Loading (CSS )?chunk|dynamically imported module|Importing a module script failed/.test(r.name+' '+r.message))reload();
});
})()`
