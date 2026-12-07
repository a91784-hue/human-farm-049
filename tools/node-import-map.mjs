// Node-side equivalent of chapter01.html's browser import map.
export async function resolve(specifier, context, nextResolve) {
  if (/^room-module-\d+$/.test(specifier)) {
    return {url:new URL('../src/'+specifier+'.js',import.meta.url).href,shortCircuit:true};
  }
  return nextResolve(specifier,context);
}
