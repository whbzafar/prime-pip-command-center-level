// Only a mounted project editor can acknowledge a change. No HTML or script commands.
type Editor={read:()=>string;apply:(command:string)=>Promise<string>}
let current:Editor|undefined
export function attachEditor(editor:Editor){
  current=editor
  return ()=>{if(current===editor)current=undefined}
}
export function editorContext(){return current?.read()||''}
export function editRequest(text:string){
  return /^(?:please\s+)?(?:move|shift|position|place|resize|paint|recolor|rename|change|adjust|make (?:it|this|the selected)|set (?:the )?text|undo|redo)\b/i.test(text.trim())
}
export async function editPreview(text:string){
  const command=text.trim().replace(/^please\s+/i,'').replace(/[.!?]+$/,'')
  if(!current)throw Error('Open Live edit in Projects first. No change was made.')
  if(!command||command.length>400)throw Error('Use a single short edit instruction.')
  return current.apply(command)
}
