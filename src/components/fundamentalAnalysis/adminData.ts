import { getStoredToken } from '../../utils/authClient';
export async function adminData<T>(path:'audit'|'diagnostics'):Promise<T>{
  const token=getStoredToken();
  const r=await fetch('/api/macro/'+path,{credentials:'same-origin',cache:'no-store',
    headers:token?{Authorization:'Bearer '+token}:{},signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('Administrator session required or data unavailable.');
  return r.json();
}
