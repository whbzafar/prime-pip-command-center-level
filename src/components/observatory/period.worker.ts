import {searchPeriod} from './research'
self.onmessage=({data})=>postMessage(searchPeriod(data))