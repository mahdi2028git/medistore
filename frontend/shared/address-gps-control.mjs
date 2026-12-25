// Leaflet's own control container, not a document-wide overlay. GPS is opt-in only.
export function addAddressGpsControl(L,map,locate){
 const control=L.control({position:'topright'})
 let button
 const click=e=>{L.DomEvent.stop(e);if(!button.disabled)locate()}
 control.onAdd=()=>{
  const shell=L.DomUtil.create('div','leaflet-bar location-gps-control')
  button=L.DomUtil.create('button','location-gps-button',shell)
  button.type='button'
  button.title='موقعیت فعلی من (GPS)'
  button.setAttribute('aria-label',button.title)
  button.textContent='◎ GPS'
  L.DomEvent.disableClickPropagation(shell)
  L.DomEvent.disableScrollPropagation(shell)
  L.DomEvent.on(button,'click',click)
  return shell
 }
 control.onRemove=()=>{if(button)L.DomEvent.off(button,'click',click)}
 control.addTo(map)
 return {
  update(disabled,busy){
   button.disabled=Boolean(disabled||busy)
   button.setAttribute('aria-busy',String(Boolean(busy)))
   button.textContent=busy?'GPS…':'◎ GPS'
  },
  remove(){control.remove()}
 }
}
