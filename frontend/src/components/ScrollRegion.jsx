import {useEffect,useRef,useState} from 'react';

// A horizontally scrolling area (a wide table on a phone) as a named region. `labelledBy` is the id of the visible heading that names it.
// It is a keyboard stop ONLY while it really overflows, so keyboard users can scroll it with the arrow keys on a phone, and wide screens
// get no extra tab stop. Browsers differ in making overflowing areas focusable by themselves, so this does not rely on that.
export default function ScrollRegion({labelledBy,className,children}){
  const ref=useRef(null);
  const [scrolls,setScrolls]=useState(false);
  useEffect(()=>{
    const el=ref.current;if(!el)return undefined;
    const measure=()=>setScrolls(el.scrollWidth>el.clientWidth+1);
    measure();
    if(typeof ResizeObserver==='undefined'){window.addEventListener('resize',measure);return()=>window.removeEventListener('resize',measure)}
    const observer=new ResizeObserver(measure);
    observer.observe(el);if(el.firstElementChild)observer.observe(el.firstElementChild); // the container resizes with the screen, the table with its content
    return()=>observer.disconnect();
  },[]);
  return <div ref={ref} className={className} role="region" aria-labelledby={labelledBy} tabIndex={scrolls?0:undefined}>{children}</div>;
}
