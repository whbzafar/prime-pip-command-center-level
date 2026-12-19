import {it,expect} from 'vitest'
import {studioRoute,lectureLink} from './studioRoute'

it('selects the right studio and retains the brief',()=>{
 const query='Build a 3D telescope'
 expect(studioRoute(query)).toEqual({page:'car',query})
 expect(studioRoute('Animate a 3D telescope')?.page).toBe('create')
 expect(studioRoute('Design a website for a car') ).toBeNull()
 expect(studioRoute('Explain a 3D object')).toBeNull()
})
it('passes only the video ID and keeps private course links for tab playback',()=>{
 expect(studioRoute('Study https://youtu.be/ABCDEFGHIJK?t=9')).toEqual({page:'video',source:'https://www.youtube.com/watch?v=ABCDEFGHIJK',query:'Study'})
 expect(lectureLink('https://drive.google.com/file/d/example')?.kind).toBe('tab')
 expect(lectureLink('https://youtube.com/playlist?list=a')).toBeNull()
 expect(lectureLink('https://password@lecture.example')).toBeNull()
 expect(lectureLink('javascript:alert(1)')).toBeNull()
})

it('opens Video Lab',()=>expect(studioRoute('Open Video Lab')?.page).toBe('video'))
