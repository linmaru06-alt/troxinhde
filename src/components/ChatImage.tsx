import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export function ChatImage({src,conversation,open, ...props}: React.ImgHTMLAttributes<HTMLImageElement> & {
  src:string; conversation:string; open?:(url:string)=>void;
}) {
  const [image,setImage] = useState<{key:string;url:string}>();
  const path = src.startsWith('chat-image:') ? src.slice(11) : '';
  useEffect(()=>{
    if (!path || !path.startsWith(conversation+'/') || path.includes('..')) return;
    let active=true;
    let url='';
    void supabase.storage.from('chat-private').download(path).then(({data})=>{
      if (!active) return;
      if (data) url=URL.createObjectURL(data);
      setImage({key:path,url});
    });
    return ()=>{ active=false; if(url) URL.revokeObjectURL(url); };
  },[path,conversation]);
  if(path && image?.key!==path) return <span>Đang tải ảnh…</span>;
  const url=path ? image?.url : src;
  if (!url) return <span>Không tải được ảnh</span>;
  return <img {...props} src={url} onClick={()=>open?.(url)} />;
}
