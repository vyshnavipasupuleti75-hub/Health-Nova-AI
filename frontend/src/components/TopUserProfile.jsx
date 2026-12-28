import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import ProfilePhoto from './ProfilePhoto';
export default function TopUserProfile(){const {user:authUser}=useAuth();const user=authUser||{};return <Link to="/profile" className="top-user-profile"><ProfilePhoto user={user} alt={user.name||'User'}/>{!user.profilePicture&&<span>{(user.name||'U')[0]}</span>}<div><b>{user.name||'Health User'}</b><small>{user.role||'Patient'}</small></div></Link>}
