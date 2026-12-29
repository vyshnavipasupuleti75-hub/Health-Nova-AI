export default function errorHandler(error,req,res,next){
  const status=Number.isInteger(error.status)&&error.status>=400&&error.status<500?error.status:500;
  if(status>=500)console.error(`[api] ${req.method} ${req.originalUrl} failed (${error.name||'Error'})`);
  if(error.code==='LIMIT_FILE_SIZE')return res.status(413).json({code:'UPLOAD_TOO_LARGE',message:'File must be no larger than 10 MiB.'});
  if(error.code==='LIMIT_UNEXPECTED_FILE')return res.status(400).json({code:'ONE_FILE_ONLY',message:'Upload one report file per request.'});
  if(error.code===11000)return res.status(409).json({message:'An account already exists for this email'});
  if(error.name==='ValidationError')return res.status(400).json({message:Object.values(error.errors).map(item=>item.message).join(', ')});
  if(status<500&&error.message)return res.status(status).json({code:error.code||'REQUEST_REJECTED',message:error.message});
  return res.status(status).json({code:'SERVER_ERROR',message:'Server error. Please try again later.'});
}
