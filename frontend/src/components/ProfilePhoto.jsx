import { useEffect, useState } from 'react';
import api from '../services/api';

export default function ProfilePhoto({ user, alt = 'Profile photo', className }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    if (!user?.profilePicture) { setSrc(''); return undefined; }
    let active = true;
    let objectUrl = '';
    api.get('/users/profile-picture', { responseType: 'blob' }).then(({ data }) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(data);
      setSrc(objectUrl);
    }).catch(() => { if (active) setSrc(''); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [user?.id, user?._id, user?.profilePicture]);
  return src ? <img src={src} alt={alt} className={className}/> : null;
}
