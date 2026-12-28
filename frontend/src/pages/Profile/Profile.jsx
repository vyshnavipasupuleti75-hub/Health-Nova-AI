import {useEffect,useRef,useState} from 'react';
import {useForm} from 'react-hook-form';
import {FiAlertCircle,FiCalendar,FiCamera,FiCheckCircle,FiDroplet,FiHome,FiMail,FiPhone,FiPhoneCall,FiTrash2,FiUpload,FiUser,FiUsers,FiHeart} from 'react-icons/fi';
import {FaRulerVertical,FaWeightScale} from 'react-icons/fa6';
import api,{getApiErrorMessage} from '../../services/api';
import ProfilePhoto from '../../components/ProfilePhoto';
import {getProfile,updateProfile} from '../../services/auth';
import {useAuth} from '../../auth/AuthContext';
import {BLOOD_GROUPS,GENDERS,LIMITS,todayIso,validators} from '../../utils/profileValidation';
import '../../styles/profile.css';

const PHOTO_TYPES=['image/jpeg','image/png','image/webp'];
const MAX_PHOTO_BYTES=3*1024*1024;
const EDITABLE_FIELDS=['name','phone','age','gender','bloodGroup','height','weight','emergencyContact','address','dateOfBirth','medicalConditions'];
// <input type="date"> only accepts YYYY-MM-DD; the API returns a full ISO timestamp. Missing values become '' so the
// controlled inputs stay controlled, but they are only ever sent back if the user changed them (see saveDetails).
const formDefaults=user=>Object.fromEntries(EDITABLE_FIELDS.map(key=>[key,key==='dateOfBirth'?(user?.dateOfBirth?String(user.dateOfBirth).slice(0,10):''):(user?.[key]??'')]));

function Field({id,label,icon:Icon,required,hint,error,children,wide}){
  return <div className={`profile-field${wide?' wide':''}${error?' has-error':''}`}>
    <label htmlFor={id}><span>{label}{required?<em className="req" title="Required"> *</em>:<small className="opt">Optional</small>}</span></label>
    <div className="pf-control"><Icon aria-hidden="true"/>{children}</div>
    {error?<p className="pf-error" id={`${id}-error`} role="alert"><FiAlertCircle aria-hidden="true"/> {error}</p>:hint?<p className="pf-hint" id={`${id}-hint`}>{hint}</p>:null}
  </div>;
}

export default function Profile(){
  const {user:authUser,updateUser}=useAuth();
  const user=authUser||{};
  const [status,setStatus]=useState({type:'',text:''});
  const [selectedFile,setSelectedFile]=useState(null);
  const [preview,setPreview]=useState('');
  const [removePending,setRemovePending]=useState(false);
  const fileInput=useRef();
  const {register,handleSubmit,reset,setError,formState:{errors,isSubmitting,isDirty}}=useForm({defaultValues:formDefaults(user),mode:'onBlur',reValidateMode:'onChange'});
  const pendingPhoto=Boolean(selectedFile)||removePending;
  const unsaved=isDirty||pendingPhoto;
  const dirtyRef=useRef(false);dirtyRef.current=unsaved;

  // Revoke each temporary preview URL once it is replaced or the page unmounts.
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview)},[preview]);

  // Load the saved profile when the page opens, so the form shows what is stored on the server and not only the
  // session copy. Never overwrites edits the user has already started.
  useEffect(()=>{
    let active=true;
    getProfile().then(({data})=>{if(!active)return;updateUser(data);if(!dirtyRef.current)reset(formDefaults(data))}).catch(()=>{if(active)setStatus({type:'info',text:'Showing your last saved details. We could not refresh them from the server just now.'})});
    return()=>{active=false};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);

  // Warn before a refresh/close would discard edits. (In-app navigation is not blocked: the app uses a plain router.)
  useEffect(()=>{
    if(!unsaved)return;
    const warn=event=>{event.preventDefault();event.returnValue=''};
    window.addEventListener('beforeunload',warn);
    return()=>window.removeEventListener('beforeunload',warn);
  },[unsaved]);

  const showStatus=(text,type='info')=>setStatus({type,text});
  const choosePhoto=event=>{const file=event.target.files?.[0];event.target.value='';if(!file)return;if(!PHOTO_TYPES.includes(file.type))return showStatus('Unsupported file. Choose a JPG, JPEG, PNG or WEBP image.','error');if(file.size>MAX_PHOTO_BYTES)return showStatus(`That image is ${(file.size/1024/1024).toFixed(1)} MB. Profile photos must be 3 MB or smaller.`,'error');setSelectedFile(file);setPreview(URL.createObjectURL(file));setRemovePending(false);showStatus('New photo selected. Click "Save Profile Details" to keep it.')};
  const removePhoto=()=>{if(selectedFile){setSelectedFile(null);setPreview('');showStatus(user.profilePicture?'New photo discarded. Your saved photo is unchanged.':'Photo selection removed.');return}if(user.profilePicture){setRemovePending(true);showStatus('Photo will be removed when you click "Save Profile Details".')}};
  const discard=()=>{reset(formDefaults(user));setSelectedFile(null);setPreview('');setRemovePending(false);setStatus({type:'info',text:'Changes discarded.'})};

  // Persist any pending photo change first, then the text fields. Each step stores the user the API returns,
  // so Dashboard and every other avatar update from the same AuthContext user.
  const saveDetails=async data=>{
    showStatus('');let photoMessage='';
    try{
      if(selectedFile){const form=new FormData();form.append('picture',selectedFile);const response=await api.post('/users/profile-picture',form,{timeout:30000});updateUser(response.data);setSelectedFile(null);setPreview('');photoMessage='Photo saved. '}
      else if(removePending){const response=await api.delete('/users/profile-picture');updateUser(response.data);setRemovePending(false);photoMessage='Photo removed. '}
    }catch(error){return showStatus(`Your photo was not saved: ${getApiErrorMessage(error,'the upload failed. Please try again.')}`,'error')}
    try{
      const payload=Object.fromEntries(EDITABLE_FIELDS.map(key=>[key,typeof data[key]==='string'?data[key].trim():data[key]]));
      const response=await updateProfile(payload);
      updateUser(response.data);
      reset(formDefaults(response.data)); // the form now shows exactly what the server stored
      showStatus(`${photoMessage}Profile details updated successfully.`,'success');
    }catch(error){
      const fieldErrors=error.response?.data?.errors;
      if(fieldErrors&&typeof fieldErrors==='object')Object.entries(fieldErrors).forEach(([field,message])=>EDITABLE_FIELDS.includes(field)&&setError(field,{type:'server',message}));
      showStatus(`${photoMessage}${getApiErrorMessage(error,'Could not update profile details.')}`,'error');
    }
  };
  const onInvalid=()=>showStatus('Please fix the highlighted fields and try again.','error');

  const imageSource=preview||(!removePending&&Boolean(user.profilePicture));
  const FIELD_IDS={name:'pf-name',phone:'pf-phone',dateOfBirth:'pf-dob',age:'pf-age',gender:'pf-gender',bloodGroup:'pf-blood',height:'pf-height',weight:'pf-weight',medicalConditions:'pf-conditions',emergencyContact:'pf-emergency',address:'pf-address'};
  const aria=name=>({'aria-invalid':errors[name]?'true':'false','aria-describedby':errors[name]?`${FIELD_IDS[name]}-error`:undefined});
  const e=name=>errors[name]?.message;

  return <>
    <header className="page-header"><div><span>PATIENT PROFILE</span><h1>Personal & Health Details</h1><p>Keep your information accurate for a more useful healthcare experience.</p></div></header>
    <section className="profile-form-card premium-profile">
      <div className="profile-banner">
        <div className="profile-photo">
          {preview?<img src={preview} alt="New profile photo preview"/>:imageSource?<ProfilePhoto user={user} alt="Profile photo"/>:<span className="large-avatar">{(user.name||'U')[0]}</span>}
          <button type="button" className="pf-cam" aria-label={imageSource?'Change profile photo':'Upload profile photo'} onClick={()=>fileInput.current.click()} disabled={isSubmitting}><FiCamera aria-hidden="true"/></button>
        </div>
        <input ref={fileInput} hidden type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onChange={choosePhoto}/>
        <div className="profile-picture-actions">
          <h2>{user.name||'HealthNova Patient'}</h2>
          <p>{user.role||'Patient'} account</p>
          <small>JPG, PNG or WEBP · up to 3 MB{pendingPhoto&&<b className="photo-pending"> · Unsaved photo change</b>}</small>
          <div>
            <button className="primary-btn photo-action" type="button" onClick={()=>fileInput.current.click()} disabled={isSubmitting}><FiUpload aria-hidden="true"/> {imageSource?'Change photo':'Upload photo'}</button>
            <button className="outline-btn remove-photo" type="button" onClick={removePhoto} disabled={isSubmitting||(!selectedFile&&(!user.profilePicture||removePending))}><FiTrash2 aria-hidden="true"/> Remove photo</button>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit(saveDetails,onInvalid)} noValidate>
        <p className="pf-legend"><em className="req">*</em> Required. Everything else is optional.</p>

        <fieldset className="pf-section"><legend><FiUser aria-hidden="true"/> Basic information</legend>
          <div className="profile-fields-grid">
            <Field id="pf-name" label="Full Name" icon={FiUser} required error={e('name')}><input id="pf-name" autoComplete="name" placeholder="Enter full name" maxLength={LIMITS.name[1]} {...aria('name')} {...register('name',{validate:validators.name})}/></Field>
            <Field id="pf-email" label="Email Address" icon={FiMail} hint="Your sign-in email cannot be changed here."><input id="pf-email" type="email" value={user.email||''} readOnly aria-readonly="true" tabIndex={0}/></Field>
            <Field id="pf-phone" label="Phone Number" icon={FiPhone} error={e('phone')}><input id="pf-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="e.g. +91 98765 43210" {...aria('phone')} {...register('phone',{validate:validators.phone})}/></Field>
            <Field id="pf-dob" label="Date of Birth" icon={FiCalendar} error={e('dateOfBirth')}><input id="pf-dob" type="date" min="1900-01-01" max={todayIso()} {...aria('dateOfBirth')} {...register('dateOfBirth',{validate:validators.dateOfBirth})}/></Field>
            <Field id="pf-age" label="Age" icon={FiUser} error={e('age')}><input id="pf-age" type="number" inputMode="numeric" min={LIMITS.age[0]} max={LIMITS.age[1]} step="1" placeholder="Years" {...aria('age')} {...register('age',{validate:validators.age})}/></Field>
            <Field id="pf-gender" label="Gender" icon={FiUsers} error={e('gender')}><select id="pf-gender" {...aria('gender')} {...register('gender',{validate:validators.gender})}><option value="">Select gender</option>{GENDERS.map(value=><option key={value}>{value}</option>)}</select></Field>
          </div>
        </fieldset>

        <fieldset className="pf-section"><legend><FiHeart aria-hidden="true"/> Health information</legend>
          <div className="profile-fields-grid cols-3">
            <Field id="pf-blood" label="Blood Group" icon={FiDroplet} error={e('bloodGroup')}><select id="pf-blood" {...aria('bloodGroup')} {...register('bloodGroup',{validate:validators.bloodGroup})}><option value="">Select blood group</option>{BLOOD_GROUPS.map(value=><option key={value}>{value}</option>)}</select></Field>
            <Field id="pf-height" label="Height (cm)" icon={FaRulerVertical} error={e('height')}><input id="pf-height" type="number" inputMode="decimal" min={LIMITS.height[0]} max={LIMITS.height[1]} step="0.1" placeholder="e.g. 170" {...aria('height')} {...register('height',{validate:validators.height})}/></Field>
            <Field id="pf-weight" label="Weight (kg)" icon={FaWeightScale} error={e('weight')}><input id="pf-weight" type="number" inputMode="decimal" min={LIMITS.weight[0]} max={LIMITS.weight[1]} step="0.1" placeholder="e.g. 65" {...aria('weight')} {...register('weight',{validate:validators.weight})}/></Field>
            <Field id="pf-conditions" label="Medical Conditions" icon={FiHeart} wide hint="Diabetes, allergies, asthma, etc." error={e('medicalConditions')}><textarea id="pf-conditions" rows="3" maxLength={LIMITS.medicalConditions} placeholder="List any known conditions" {...aria('medicalConditions')} {...register('medicalConditions',{validate:validators.medicalConditions})}/></Field>
          </div>
        </fieldset>

        <fieldset className="pf-section"><legend><FiPhoneCall aria-hidden="true"/> Contact & address</legend>
          <div className="profile-fields-grid">
            <Field id="pf-emergency" label="Emergency Contact" icon={FiPhoneCall} error={e('emergencyContact')}><input id="pf-emergency" type="tel" inputMode="tel" placeholder="Emergency contact number" {...aria('emergencyContact')} {...register('emergencyContact',{validate:validators.emergencyContact})}/></Field>
            <Field id="pf-address" label="Address" icon={FiHome} error={e('address')}><textarea id="pf-address" rows="3" maxLength={LIMITS.address} placeholder="Residential address" {...aria('address')} {...register('address',{validate:validators.address})}/></Field>
          </div>
        </fieldset>

        <div className="pf-actions">
          <div className="pf-feedback">
            {status.text?<p className={`profile-status ${status.type==='error'?'error-text':status.type==='success'?'success-text':''}`} role={status.type==='error'?'alert':'status'}>{status.type==='success'?<FiCheckCircle aria-hidden="true"/>:status.type==='error'?<FiAlertCircle aria-hidden="true"/>:null}<span>{status.text}</span></p>:unsaved?<p className="pf-unsaved" role="status">You have unsaved changes.</p>:null}
          </div>
          <div className="pf-buttons">
            <button type="button" className="outline-btn pf-discard" onClick={discard} disabled={isSubmitting||!unsaved}>Discard changes</button>
            <button className="primary-btn save-profile" disabled={isSubmitting||!unsaved}>{isSubmitting?'Saving...':'Save Profile Details'}</button>
          </div>
        </div>
      </form>
    </section>
  </>;
}
