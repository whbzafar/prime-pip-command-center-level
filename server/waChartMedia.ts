import {createHash} from 'node:crypto';
import {Readable} from 'node:stream';

// Baileys reads the stream and uses the URL field as its media-cache key.
// No external URL, recipient, caption or phone number enters the key.
export function chartMedia(image:Buffer){
  const digest=createHash('sha256').update(image).digest('hex');
  return {stream:Readable.from([image]),url:'urn:sha256:'+digest};
}

// Socket-scoped. Cache encrypted upload descriptors for a single H1 alert window.
export function chartUploadCache(){
  const items=new Map<string,{value:Uint8Array;until:number}>();
  return {
    get(key:string){
      const item=items.get(key);
      if(item && Date.now()<item.until)return item.value;
      items.delete(key);
    },
    set(key:string,value:Uint8Array){
      items.set(key,{value,until:Date.now()+180000});
      if(items.size>32)items.delete(items.keys().next().value!);
    },
    del(key:string){items.delete(key)}
  };
}
