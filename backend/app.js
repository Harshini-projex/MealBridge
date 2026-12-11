import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import { authenticate, allow } from './middleware/auth.js';
import { User, Donation, DonationRequest, Pickup, Notification, ActivityLog, Report } from './models/index.js';

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL?.split(',') || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 100 }));
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const publicUser = u => ({ id: u._id, name: u.name, organizationName: u.organizationName, email: u.email, phone: u.phone, role: u.role, address: u.address, location: u.location, verificationStatus: u.verificationStatus, serviceArea: u.serviceArea, collectionCapacity: u.collectionCapacity, preferredCategories: u.preferredCategories, verificationDocumentUrl: u.verificationDocumentUrl, registrationNumber: u.registrationNumber, donorType: u.donorType });
const pageArgs = req => ({ page: Math.max(1, Number(req.query.page) || 1), limit: Math.min(100, Math.max(1, Number(req.query.limit) || 12)) });
const validCoordinates = (lat,lng) => lat !== undefined && lng !== undefined && String(lat).trim() !== '' && String(lng).trim() !== '' && Number.isFinite(+lat) && Number.isFinite(+lng) && Math.abs(+lat) <= 90 && Math.abs(+lng) <= 180;
const monthlySeries = (items,dateOf,valueOf=()=>1) => Array.from({length:6},(_,i)=>new Date(new Date().getFullYear(),new Date().getMonth()-5+i,1)).map(m=>({month:m.toLocaleString('en',{month:'short'}),value:items.filter(x=>{const d=new Date(dateOf(x));return d.getFullYear()===m.getFullYear()&&d.getMonth()===m.getMonth()}).reduce((n,x)=>n+valueOf(x),0)}));
async function notify(user, title, message, type, relatedId) { await Notification.create({ user, title, message, type, relatedId }); }
async function audit(actor, action, entityType, entityId, detail={}) { await ActivityLog.create({ actor, action, entityType, entityId, detail }); }
const cloudReady = () => process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET;
if (cloudReady()) cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET });
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (req,file,cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(file.mimetype)) });

app.get('/api/health', (req,res) => res.json({ ok: true, database: 'connected' }));
app.post('/api/auth/register', asyncRoute(async (req,res) => {
  const { name, organizationName, email, phone, password, role, address, donorType, registrationNumber, serviceArea, collectionCapacity, preferredCategories, verificationDocumentUrl, latitude, longitude } = req.body;
  if (!name || !organizationName || !email || !phone || !address || !password || !['donor','ngo'].includes(role)) return res.status(400).json({ error: 'Name, organization, email, phone, address, password and a valid role are required' });
  if(role==='ngo'&&(!registrationNumber||!serviceArea||!(Number(collectionCapacity)>0)))return res.status(400).json({error:'NGO registration number, service area and positive collection capacity are required'});
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  const categories=['Cooked Meals','Bakery','Fruits','Vegetables','Packaged Food','Dairy','Other'];
  if(preferredCategories!==undefined&&(!Array.isArray(preferredCategories)||preferredCategories.some(x=>!categories.includes(x))))return res.status(400).json({error:'preferredCategories must be an array of supported food categories'});
  if(verificationDocumentUrl){try{const u=new URL(verificationDocumentUrl);if(!['http:','https:'].includes(u.protocol))throw new Error();}catch{return res.status(400).json({error:'verificationDocumentUrl must be a valid HTTP or HTTPS URL'});}}
  if (await User.exists({ email: String(email).toLowerCase() })) return res.status(409).json({ error: 'Email is already registered' });
  const location = validCoordinates(latitude,longitude) ? { type: 'Point', coordinates: [+longitude,+latitude] } : undefined;
  const user = await User.create({ name, organizationName, email, phone, passwordHash: await bcrypt.hash(password,12), role, address, donorType, registrationNumber, verificationDocumentUrl, preferredCategories: Array.isArray(preferredCategories)?preferredCategories.filter(Boolean):[], serviceArea, collectionCapacity: Number(collectionCapacity)||0, location, verificationStatus: role==='ngo'?'pending':undefined });
  await audit(user._id,'registered','User',user._id,{role});
  res.status(201).json({ user: publicUser(user), message: role==='ngo'?'Account created and awaiting administrator verification':'Account created' });
}));
app.post('/api/auth/login', asyncRoute(async (req,res) => {
  const user = await User.findOne({email:String(req.body.email||'').toLowerCase()}).select('+passwordHash');
  if (!user || !await bcrypt.compare(req.body.password||'',user.passwordHash) || !user.active) return res.status(401).json({error:'Email or password is incorrect'});
  const token = jwt.sign({sub:user.id},process.env.JWT_SECRET,{expiresIn:process.env.JWT_EXPIRES_IN||'1d'});
  res.json({token,user:publicUser(user)});
}));
app.post('/api/auth/logout', authenticate, (req,res)=>res.json({message:'Logged out; discard the bearer token on this device'}));
app.get('/api/auth/me', authenticate, (req,res)=>res.json({user:publicUser(req.user)}));

app.get('/api/users/profile', authenticate, (req,res)=>res.json({user:publicUser(req.user)}));
app.put('/api/users/profile', authenticate, asyncRoute(async(req,res)=>{
  const allowed=['name','organizationName','phone','address','serviceArea','collectionCapacity','preferredCategories','verificationDocumentUrl'];
  if(req.body.verificationDocumentUrl){try{const u=new URL(req.body.verificationDocumentUrl);if(!['http:','https:'].includes(u.protocol))throw new Error();}catch{return res.status(400).json({error:'verificationDocumentUrl must be a valid HTTP or HTTPS URL'});}}
  for(const key of allowed) if(req.body[key]!==undefined) req.user[key]=req.body[key];
  if(validCoordinates(req.body.latitude,req.body.longitude)) req.user.location={type:'Point',coordinates:[+req.body.longitude,+req.body.latitude]};
  await req.user.save(); res.json({user:publicUser(req.user)});
}));

app.post('/api/donations', authenticate, allow('donor'), upload.single('image'), asyncRoute(async(req,res)=>{
  const b=req.body; const quantity=Number(b.quantity), prep=new Date(b.preparationDate), deadline=new Date(b.deadline);
  if(!b.title||!b.category||!b.unit||!b.pickupAddress||!(quantity>0)||!Number.isFinite(+prep)||prep>new Date()||!Number.isFinite(+deadline)||deadline<=new Date()||prep>deadline) return res.status(400).json({error:'Valid title, quantity, preparation time and future collection deadline are required'});
  let imageUrl=b.imageUrl;
  if(req.file){ if(!cloudReady()) return res.status(503).json({error:'Image upload is unavailable until Cloudinary credentials are configured'}); imageUrl=await new Promise((resolve,reject)=>{const stream=cloudinary.uploader.upload_stream({folder:'mealbridge'},(e,r)=>e?reject(e):resolve(r.secure_url)); stream.end(req.file.buffer);}); }
  const coords=validCoordinates(b.latitude,b.longitude)?{type:'Point',coordinates:[+b.longitude,+b.latitude]}:undefined;
  const donation=await Donation.create({donor:req.user._id,title:b.title,description:b.description,category:b.category,quantity,availableQuantity:quantity,unit:b.unit,imageUrl,preparationDate:prep,deadline,foodType:b.foodType,pickupAddress:b.pickupAddress,location:coords,instructions:b.instructions});
  await audit(req.user._id,'created','Donation',donation._id); res.status(201).json({donation});
}));
app.get('/api/donations/my-donations',authenticate,allow('donor'),asyncRoute(async(req,res)=>{
  const {page,limit}=pageArgs(req), q={donor:req.user._id};
  if(req.query.status) q.status=req.query.status; if(req.query.category) q.category=req.query.category;
  if(req.query.search) q.title={$regex:String(req.query.search).slice(0,80),$options:'i'};
  const [items,total]=await Promise.all([Donation.find(q).sort({createdAt:-1}).skip((page-1)*limit).limit(limit).lean(),Donation.countDocuments(q)]);
  res.json({items,total,page,limit,pages:Math.ceil(total/limit)});
}));
app.get('/api/donations/recommended',authenticate,allow('ngo'),asyncRoute(async(req,res)=>{
  if(req.user.verificationStatus!=='verified') return res.status(403).json({error:'NGO verification is required to view recommendations'});
  const [lng,lat]=req.user.location?.coordinates||[];
  if(req.query.maxDistance&&!req.user.location?.coordinates)return res.status(400).json({error:'Add your organization coordinates in Profile before filtering by distance'});
  const claimed=await DonationRequest.distinct('donation',{ngo:req.user._id,status:{$in:['approved','completed']}});
  const q={_id:{$nin:claimed},status:{$in:['available','requested']},deadline:{$gt:new Date()},availableQuantity:{$gt:0}};
  if(req.query.category)q.category=req.query.category;
  if(req.query.foodType)q.foodType=req.query.foodType;
  if(req.query.minQuantity||req.query.maxQuantity)q.availableQuantity={...(req.query.minQuantity?{$gte:Number(req.query.minQuantity)}:{}),...(req.query.maxQuantity?{$lte:Number(req.query.maxQuantity)}:{})};
  if(req.query.deadlineBefore)q.deadline={$gt:new Date(),$lte:new Date(req.query.deadlineBefore)};
  if(req.query.maxDistance){const maxDistance=Math.min(500,Math.max(1,Number(req.query.maxDistance)||100));q.location={$geoWithin:{$centerSphere:[[lng,lat],maxDistance/6378.1]}};}
  const items=await Donation.find(q).populate('donor','organizationName location').limit(500);
  let result=items.map(d=>{
    const [dlng,dlat]=d.location?.coordinates||[]; let distance=null;
    if(lat!=null&&dlat!=null){const r=x=>x*Math.PI/180, a=Math.sin(r(dlat-lat)/2)**2+Math.cos(r(lat))*Math.cos(r(dlat))*Math.sin(r(dlng-lng)/2)**2; distance=6371*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));}
    const reasons=[]; let score=0;
    if(distance==null){score+=8;} else {const n=Math.max(0,30*(1-Math.min(distance,100)/100));score+=n;if(distance<=20)reasons.push('Nearby pickup');}
    if(req.user.preferredCategories?.includes(d.category)){score+=20;reasons.push('Preferred food category');}
    const fit=req.user.collectionCapacity>0?Math.min(1,req.user.collectionCapacity/d.availableQuantity):0.5; score+=20*fit;if(fit>=0.8)reasons.push('Quantity fits collection capacity');
    const hrs=(new Date(d.deadline)-Date.now())/36e5; const urgency=Math.max(0,Math.min(20,20*(1-Math.max(0,hrs)/72)));score+=urgency;if(hrs<=24)reasons.push('Deadline approaching');
    if(req.user.serviceArea && d.pickupAddress.toLowerCase().includes(req.user.serviceArea.toLowerCase())){score+=10;reasons.push('Within your service area');}
    return {donation:d,distanceKm:distance==null?null:Math.round(distance*10)/10,score:Math.round(Math.min(score,100)),reasons};
  });
  const term=String(req.query.search||req.query.location||'').slice(0,80).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  if(term)result=result.filter(x=>[x.donation.title,x.donation.category,x.donation.pickupAddress,x.donation.donor?.organizationName].some(v=>new RegExp(term,'i').test(String(v||''))));
  if(req.query.sort==='nearest')result.sort((a,b)=>(a.distanceKm??Infinity)-(b.distanceKm??Infinity));
  else if(req.query.sort==='latest')result.sort((a,b)=>new Date(b.donation.createdAt)-new Date(a.donation.createdAt));
  else if(req.query.sort==='expiring')result.sort((a,b)=>new Date(a.donation.deadline)-new Date(b.donation.deadline));
  else result.sort((a,b)=>b.score-a.score);
  const {page,limit}=pageArgs(req),total=result.length;
  res.json({items:result.slice((page-1)*limit,page*limit),total,page,limit,pages:Math.ceil(total/limit),rules:'Score weights: distance 30, category preference 20, capacity fit 20, deadline urgency 20, service-area text match 10. Missing distance receives 8 points.'});
}));
app.get('/api/donations',authenticate,asyncRoute(async(req,res)=>{
  const {page,limit}=pageArgs(req), q={status:{$in:['available','requested']},deadline:{$gt:new Date()},availableQuantity:{$gt:0}};
  if(req.query.category)q.category=req.query.category;
  if(req.query.foodType)q.foodType=req.query.foodType;
  if(req.query.minQuantity||req.query.maxQuantity)q.availableQuantity={...(req.query.minQuantity?{$gte:Number(req.query.minQuantity)}:{}),...(req.query.maxQuantity?{$lte:Number(req.query.maxQuantity)}:{})};
  if(req.query.deadlineBefore)q.deadline={$gt:new Date(),$lte:new Date(req.query.deadlineBefore)};
  if(req.query.search){const safe=String(req.query.search).slice(0,80).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); const ids=await User.find({role:'donor',organizationName:{$regex:safe,$options:'i'}}).distinct('_id'); q.$or=[{title:{$regex:safe,$options:'i'}},{category:{$regex:safe,$options:'i'}},{pickupAddress:{$regex:safe,$options:'i'}},{donor:{$in:ids}}];}
  if(req.user.role==='ngo'&&req.user.verificationStatus!=='verified') return res.status(403).json({error:'NGO verification is required to discover donations'});
  if(req.user.role==='ngo'){const claimed=await DonationRequest.distinct('donation',{ngo:req.user._id,status:{$in:['approved','completed']}});if(claimed.length)q._id={$nin:claimed};}
  const nearest=req.query.sort==='nearest'&&req.user.location?.coordinates, maxDistance=Math.min(500,Math.max(1,Number(req.query.maxDistance)||100));
  if(req.query.sort==='nearest'&&!req.user.location?.coordinates)return res.status(400).json({error:'Add your organization coordinates in Profile before sorting by distance'});
  let sort=nearest?{}:{createdAt:-1}; if(req.query.sort==='expiring')sort={deadline:1};
  const countQuery={...q};
  if(req.query.maxDistance&&req.user.location?.coordinates){const [lng,lat]=req.user.location.coordinates;countQuery.location={$geoWithin:{$centerSphere:[[lng,lat],maxDistance/6378.1]}};q.location=nearest?{$near:{$geometry:req.user.location,$maxDistance:maxDistance*1000}}:countQuery.location;}
  let query=Donation.find(q).populate('donor','organizationName name location').sort(sort);
  const [items,total]=await Promise.all([query.skip((page-1)*limit).limit(limit).lean(),Donation.countDocuments(countQuery)]);
  res.json({items:items.map(d=>({...d,distanceKm:d.distanceMeters?Math.round(d.distanceMeters/100)/10:undefined})),total,page,limit,pages:Math.ceil(total/limit)});
}));
app.get('/api/donations/:id',authenticate,asyncRoute(async(req,res)=>{const d=await Donation.findById(req.params.id).populate('donor','organizationName name location'); if(!d)return res.status(404).json({error:'Donation not found'});res.json({donation:d});}));
app.put('/api/donations/:id',authenticate,allow('donor'),asyncRoute(async(req,res)=>{const d=await Donation.findOne({_id:req.params.id,donor:req.user._id}); if(!d)return res.status(404).json({error:'Donation not found'});if(['completed','collected','cancelled'].includes(d.status))return res.status(409).json({error:'This donation can no longer be edited'});for(const k of ['title','description','category','pickupAddress','instructions','deadline','foodType'])if(req.body[k]!==undefined)d[k]=req.body[k];await d.save();res.json({donation:d});}));
app.delete('/api/donations/:id',authenticate,allow('donor'),asyncRoute(async(req,res)=>{const d=await Donation.findOne({_id:req.params.id,donor:req.user._id});if(!d)return res.status(404).json({error:'Donation not found'});if(['completed','collected'].includes(d.status))return res.status(409).json({error:'Completed donation cannot be cancelled'});d.status='cancelled';await d.save();res.json({message:'Donation cancelled'});}));

app.post('/api/requests',authenticate,allow('ngo'),asyncRoute(async(req,res)=>{
  if(req.user.verificationStatus!=='verified')return res.status(403).json({error:'Verified NGO account required'});
  const {donationId,requestedQuantity,beneficiaries,pickupDate,pickupTime,message}=req.body, qty=Number(requestedQuantity),date=new Date(pickupDate);
  const d=await Donation.findOne({_id:donationId,status:{$in:['available','requested']},deadline:{$gt:new Date()}});if(!d)return res.status(404).json({error:'Available donation not found'});
  if(!(qty>0)||qty>d.availableQuantity||!Number.isFinite(+date)||date>d.deadline||date<new Date())return res.status(400).json({error:'Quantity or pickup date is invalid'});
  if(await DonationRequest.exists({donation:d._id,ngo:req.user._id,status:{$in:['pending','approved','completed']}}))return res.status(409).json({error:'You already have an active or completed request for this donation'});
  const request=await DonationRequest.create({donation:d._id,ngo:req.user._id,requestedQuantity:qty,beneficiaries:Number(beneficiaries)||1,pickupDate:date,pickupTime,message});
  d.status='requested';await d.save();await notify(d.donor,'New food request',`${req.user.organizationName} requested ${qty} ${d.unit} of ${d.title}`,'request',request._id);await audit(req.user._id,'requested','DonationRequest',request._id);res.status(201).json({request});
}));
app.get('/api/requests/my-requests',authenticate,allow('ngo'),asyncRoute(async(req,res)=>{const {page,limit}=pageArgs(req),q={ngo:req.user._id};if(req.query.status)q.status=req.query.status;const [items,total]=await Promise.all([DonationRequest.find(q).populate({path:'donation',populate:{path:'donor',select:'organizationName phone'}}).sort({createdAt:-1}).skip((page-1)*limit).limit(limit),DonationRequest.countDocuments(q)]);res.json({items,total,page,limit,pages:Math.ceil(total/limit)});}));
app.get('/api/requests/incoming',authenticate,allow('donor'),asyncRoute(async(req,res)=>{const ds=await Donation.find({donor:req.user._id}).distinct('_id');const items=await DonationRequest.find({donation:{$in:ds}}).populate('ngo','organizationName name phone verificationStatus').populate('donation','title unit pickupAddress deadline').sort({createdAt:-1});res.json({items});}));
app.patch('/api/requests/:id/approve',authenticate,allow('donor'),asyncRoute(async(req,res)=>{
  const r=await DonationRequest.findById(req.params.id).populate('ngo','organizationName');if(!r)return res.status(404).json({error:'Request not found'});
  const d=await Donation.findOne({_id:r.donation,donor:req.user._id});if(!d)return res.status(404).json({error:'Request not found'});if(r.status!=='pending')return res.status(409).json({error:'Request is no longer pending'});
  const claimed=await DonationRequest.findOneAndUpdate({_id:r._id,status:'pending'},{$set:{status:'approved'}},{returnDocument:'after'});
  if(!claimed)return res.status(409).json({error:'Request is no longer pending'});
  const updated=await Donation.findOneAndUpdate({_id:d._id,status:{$in:['requested','available']},availableQuantity:{$gte:r.requestedQuantity},deadline:{$gt:new Date()}},{$inc:{availableQuantity:-r.requestedQuantity}},{returnDocument:'after'});
  if(!updated){await DonationRequest.updateOne({_id:r._id,status:'approved'},{$set:{status:'pending'}});return res.status(409).json({error:'Insufficient available quantity or donation expired'});}
  r.status='approved';updated.status=updated.availableQuantity>0?'available':'approved';await updated.save();
  await Pickup.create({donation:d._id,request:r._id,donor:req.user._id,ngo:r.ngo._id,scheduledDate:r.pickupDate,scheduledTime:r.pickupTime,pickupAddress:d.pickupAddress});
  await notify(r.ngo._id,'Request approved',`Your request for ${d.title} was approved`,'approval',r._id);await audit(req.user._id,'approved','DonationRequest',r._id);res.json({request:r,donation:updated});
}));
app.patch('/api/requests/:id/reject',authenticate,allow('donor'),asyncRoute(async(req,res)=>{const r=await DonationRequest.findById(req.params.id).populate('ngo','organizationName');if(!r)return res.status(404).json({error:'Request not found'});const d=await Donation.findOne({_id:r.donation,donor:req.user._id});if(!d)return res.status(404).json({error:'Request not found'});if(r.status!=='pending')return res.status(409).json({error:'Request is no longer pending'});r.status='rejected';await r.save();const other=await DonationRequest.exists({donation:d._id,status:'pending'});d.status=other?'requested':(d.deadline>new Date()&&d.availableQuantity>0?'available':'expired');await d.save();await notify(r.ngo._id,'Request declined',`Your request for ${d.title} was declined`,'rejection',r._id);res.json({request:r});}));
app.patch('/api/requests/:id/cancel',authenticate,allow('ngo'),asyncRoute(async(req,res)=>{const r=await DonationRequest.findOne({_id:req.params.id,ngo:req.user._id,status:'pending'});if(!r)return res.status(404).json({error:'Pending request not found'});r.status='cancelled';await r.save();const pending=await DonationRequest.exists({donation:r.donation,status:'pending'});const d=await Donation.findById(r.donation);if(d){d.status=pending?'requested':(d.deadline>new Date()?'available':'expired');await d.save();}res.json({request:r});}));

app.get('/api/pickups/my-pickups',authenticate,asyncRoute(async(req,res)=>{const q=req.user.role==='donor'?{donor:req.user._id}:{ngo:req.user._id};res.json({items:await Pickup.find(q).populate('donation').populate('request').populate('ngo','organizationName phone').populate('donor','organizationName phone').sort({scheduledDate:1})});}));
app.patch('/api/pickups/:id/schedule',authenticate,allow('donor'),asyncRoute(async(req,res)=>{const p=await Pickup.findOne({_id:req.params.id,donor:req.user._id});if(!p)return res.status(404).json({error:'Pickup not found'});const date=new Date(req.body.scheduledDate);if(!Number.isFinite(+date)||date<new Date())return res.status(400).json({error:'Choose a valid future pickup date'});p.scheduledDate=date;p.scheduledTime=req.body.scheduledTime||p.scheduledTime;p.status='scheduled';await p.save();const d=await Donation.findById(p.donation);d.status='pickup_scheduled';await d.save();await notify(p.ngo,'Pickup scheduled',`Pickup for ${d.title} has been scheduled`,'pickup',p._id);res.json({pickup:p});}));
app.patch('/api/pickups/:id/confirm-collection',authenticate,allow('ngo'),asyncRoute(async(req,res)=>{const p=await Pickup.findOne({_id:req.params.id,ngo:req.user._id});if(!p)return res.status(404).json({error:'Pickup not found'});if(p.status!=='scheduled')return res.status(409).json({error:'Pickup is not awaiting collection'});const r=await DonationRequest.findById(p.request),qty=Number(req.body.collectedQuantity);if(!r||!(qty>0)||qty>r.requestedQuantity)return res.status(400).json({error:'Collected quantity must be positive and no greater than the approved quantity'});p.status='completed';p.collectedQuantity=qty;p.confirmedAt=new Date();await p.save();r.status='completed';await r.save();const d=await Donation.findById(p.donation);if(d.availableQuantity===0)d.status='completed';else if(d.deadline<=new Date())d.status='expired';else d.status='available';await d.save();await notify(p.donor,'Collection confirmed',`Collection of ${d.title} was confirmed`,'collection',p._id);await audit(req.user._id,'confirmed collection','Pickup',p._id);res.json({pickup:p,donation:d});}));

app.get('/api/notifications',authenticate,asyncRoute(async(req,res)=>{const items=await Notification.find({user:req.user._id}).sort({createdAt:-1}).limit(100);res.json({items,unread:items.filter(n=>!n.readAt).length});}));
app.patch('/api/notifications/read-all',authenticate,asyncRoute(async(req,res)=>{await Notification.updateMany({user:req.user._id,readAt:null},{$set:{readAt:new Date()}});res.json({message:'Notifications marked read'});}));
app.patch('/api/notifications/:id/read',authenticate,asyncRoute(async(req,res)=>{const n=await Notification.findOneAndUpdate({_id:req.params.id,user:req.user._id},{$set:{readAt:new Date()}},{returnDocument:'after'});if(!n)return res.status(404).json({error:'Notification not found'});res.json({notification:n});}));

app.get('/api/analytics/donor',authenticate,allow('donor'),asyncRoute(async(req,res)=>{const ds=await Donation.find({donor:req.user._id});const ids=ds.map(d=>d._id);const requests=await DonationRequest.find({donation:{$in:ids}});const sum=ds.reduce((a,d)=>a+d.quantity,0);res.json({totalDonations:ds.length,availableDonations:ds.filter(d=>d.status==='available').length,pendingRequests:requests.filter(r=>r.status==='pending').length,approvedDonations:requests.filter(r=>r.status==='approved').length,completedDonations:ds.filter(d=>d.status==='completed').length,totalFoodDonated:sum,byStatus:ds.reduce((a,d)=>(a[d.status]=(a[d.status]||0)+1,a),{}),byCategory:ds.reduce((a,d)=>(a[d.category]=(a[d.category]||0)+d.quantity,a),{}),monthly:monthlySeries(ds,d=>d.createdAt)});}));
app.get('/api/analytics/ngo',authenticate,allow('ngo'),asyncRoute(async(req,res)=>{const requests=await DonationRequest.find({ngo:req.user._id}).populate('donation');const done=requests.filter(r=>r.status==='completed');const nearbyAvailableDonations=req.user.location?.coordinates?await Donation.countDocuments({status:{$in:['available','requested']},deadline:{$gt:new Date()},availableQuantity:{$gt:0},location:{$geoWithin:{$centerSphere:[req.user.location.coordinates,50/6378.1]}}}):0;res.json({nearbyAvailableDonations,requestsSent:requests.length,approvedRequests:requests.filter(r=>r.status==='approved').length,scheduledPickups:await Pickup.countDocuments({ngo:req.user._id,status:'scheduled'}),totalFoodCollected:done.reduce((s,r)=>s+r.requestedQuantity,0),mealsSupported:done.reduce((s,r)=>s+(r.donation?.unit==='meals'?r.requestedQuantity:r.beneficiaries),0),completedCollections:done.length,byRequestStatus:requests.reduce((a,r)=>(a[r.status]=(a[r.status]||0)+1,a),{}),byCategory:done.reduce((a,r)=>{const c=r.donation?.category||'Other';a[c]=(a[c]||0)+r.requestedQuantity;return a},{}),monthly:monthlySeries(done,r=>r.updatedAt,r=>r.requestedQuantity),mealsAssumption:'For quantities measured in meals, count quantity; for other units, count reported beneficiaries.'});}));
app.get('/api/analytics/admin',authenticate,allow('admin'),asyncRoute(async(req,res)=>{const [users,donations,requests,successfulPickups]=await Promise.all([User.find().select('-passwordHash').lean(),Donation.find().lean(),DonationRequest.find().lean(),Pickup.countDocuments({status:'completed'})]);res.json({totalUsers:users.length,totalDonors:users.filter(u=>u.role==='donor').length,totalNgos:users.filter(u=>u.role==='ngo').length,verifiedNgos:users.filter(u=>u.role==='ngo'&&u.verificationStatus==='verified').length,pendingVerifications:users.filter(u=>u.role==='ngo'&&u.verificationStatus==='pending').length,totalDonations:donations.length,completedDonations:donations.filter(d=>d.status==='completed').length,successfulPickups,totalFoodRedistributed:requests.filter(r=>r.status==='completed').reduce((s,r)=>s+r.requestedQuantity,0),byRole:{Donors:users.filter(u=>u.role==='donor').length,NGOs:users.filter(u=>u.role==='ngo').length,Administrators:users.filter(u=>u.role==='admin').length},byDonationStatus:donations.reduce((a,d)=>(a[d.status]=(a[d.status]||0)+1,a),{}),byCategory:donations.reduce((a,d)=>(a[d.category]=(a[d.category]||0)+d.quantity,a),{}),byRequestStatus:requests.reduce((a,r)=>(a[r.status]=(a[r.status]||0)+1,a),{}),monthly:monthlySeries(donations.filter(d=>d.status==='completed'),d=>d.updatedAt)});}));

app.get('/api/admin/users',authenticate,allow('admin'),asyncRoute(async(req,res)=>{const q={};if(req.query.role)q.role=req.query.role;if(req.query.search)q.$or=[{email:{$regex:req.query.search,$options:'i'}},{organizationName:{$regex:req.query.search,$options:'i'}}];res.json({items:await User.find(q).select('-passwordHash').sort({createdAt:-1}).limit(200)});}));
app.patch('/api/admin/users/:id/status',authenticate,allow('admin'),asyncRoute(async(req,res)=>{const u=await User.findByIdAndUpdate(req.params.id,{active:Boolean(req.body.active)},{returnDocument:'after'}).select('-passwordHash');if(!u)return res.status(404).json({error:'User not found'});res.json({user:u});}));
app.get('/api/admin/ngos/pending',authenticate,allow('admin'),asyncRoute(async(req,res)=>res.json({items:await User.find({role:'ngo',verificationStatus:'pending'}).select('-passwordHash')})));
app.patch('/api/admin/ngos/:id/verify',authenticate,allow('admin'),asyncRoute(async(req,res)=>{const u=await User.findOneAndUpdate({_id:req.params.id,role:'ngo'},{verificationStatus:'verified'},{returnDocument:'after'});if(!u)return res.status(404).json({error:'NGO not found'});await notify(u._id,'NGO verified','Your organization is verified and can now request donations','verification',u._id);res.json({user:publicUser(u)});}));
app.patch('/api/admin/ngos/:id/reject',authenticate,allow('admin'),asyncRoute(async(req,res)=>{const u=await User.findOneAndUpdate({_id:req.params.id,role:'ngo'},{verificationStatus:'rejected'},{returnDocument:'after'});if(!u)return res.status(404).json({error:'NGO not found'});await notify(u._id,'Verification declined',req.body.reason||'Please contact support for details','verification',u._id);res.json({user:publicUser(u)});}));
app.get('/api/admin/donations',authenticate,allow('admin'),asyncRoute(async(req,res)=>res.json({items:await Donation.find(req.query.status?{status:req.query.status}:{}).populate('donor','organizationName').sort({createdAt:-1}).limit(200)})));
app.get('/api/admin/requests',authenticate,allow('admin'),asyncRoute(async(req,res)=>res.json({items:await DonationRequest.find().populate('ngo','organizationName').populate('donation','title').sort({createdAt:-1}).limit(200)})));
app.get('/api/admin/reports',authenticate,allow('admin'),asyncRoute(async(req,res)=>res.json({items:await Report.find().populate('reporter','organizationName email').sort({createdAt:-1})})));
app.get('/api/admin/pickups',authenticate,allow('admin'),asyncRoute(async(req,res)=>{const q=req.query.status?{status:req.query.status}:{};res.json({items:await Pickup.find(q).populate('donation','title unit').populate('request','requestedQuantity beneficiaries').populate('ngo','organizationName phone').populate('donor','organizationName phone').sort({scheduledDate:1,createdAt:-1}).limit(200)});}));
app.get('/api/reports/export',authenticate,asyncRoute(async(req,res)=>{
 const role=req.user.role, userId=req.user._id;
 const donationQuery=role==='donor'?{donor:userId}:{};
 const requestQuery=role==='donor'?{}:role==='ngo'?{ngo:userId}:{};
 const donations=role==='ngo'?[]:await Donation.find(donationQuery).populate('donor','name organizationName phone address').sort({createdAt:-1}).lean();
 const donationIds=donations.map(d=>d._id);
 if(role==='donor')requestQuery.donation={$in:donationIds};
 const requests=await DonationRequest.find(requestQuery).populate({path:'donation',populate:{path:'donor',select:'name organizationName phone address'}}).populate('ngo','name organizationName phone address serviceArea').sort({createdAt:-1}).lean();
 const pickupQuery=role==='donor'?{donor:userId}:role==='ngo'?{ngo:userId}:{};
 const pickups=await Pickup.find(pickupQuery).populate('donation','title category quantity availableQuantity unit pickupAddress deadline').populate('request','requestedQuantity beneficiaries status').populate('donor','name organizationName phone address').populate('ngo','name organizationName phone address serviceArea').sort({createdAt:-1}).lean();
 const pickupByRequest=new Map(pickups.map(p=>[String(p.request?._id||p.request),p]));
 const rows=requests.map(r=>{const d=r.donation||{}, donor=d.donor||{}, ngo=r.ngo||{}, p=pickupByRequest.get(String(r._id));return {"Donation":d.title||'',"Category":d.category||'',"Donor organization":donor.organizationName||'',"Donor contact":donor.phone||'',"Donor location":d.pickupAddress||donor.address||'',"NGO organization":ngo.organizationName||'',"NGO contact":ngo.phone||'',"NGO location":ngo.serviceArea||ngo.address||'',"Listed quantity":d.quantity??'',"Available quantity":d.availableQuantity??'',"Requested quantity":r.requestedQuantity??'',"Collected quantity":p?.collectedQuantity??'',"Unit":d.unit||'',"Beneficiaries":r.beneficiaries??'',"Request status":r.status||'',"Pickup status":p?.status||'',"Pickup date":p?.scheduledDate?new Date(p.scheduledDate).toISOString():'',"Pickup time":p?.scheduledTime||'',"Food deadline":d.deadline?new Date(d.deadline).toISOString():''}});
 const included=new Set(requests.map(r=>String(r.donation?._id||r.donation)));
 if(role!=='ngo')for(const d of donations)if(!included.has(String(d._id))){const donor=d.donor||{};rows.push({"Donation":d.title||'',"Category":d.category||'',"Donor organization":donor.organizationName||'',"Donor contact":donor.phone||'',"Donor location":d.pickupAddress||donor.address||'',"NGO organization":'',"NGO contact":'',"NGO location":'',"Listed quantity":d.quantity??'',"Available quantity":d.availableQuantity??'',"Requested quantity":'',"Collected quantity":'',"Unit":d.unit||'',"Beneficiaries":'',"Request status":'',"Pickup status":'',"Pickup date":'',"Pickup time":'',"Food deadline":d.deadline?new Date(d.deadline).toISOString():''});}
 res.json({generatedAt:new Date().toISOString(),role,items:rows});
}));
app.post('/api/reports',authenticate,asyncRoute(async(req,res)=>{const type=req.body.type||'feedback';const subject=String(req.body.subject||'').trim();const description=String(req.body.description||'').trim();if(!['feedback','complaint'].includes(type))return res.status(400).json({error:'Type must be feedback or complaint'});if(!subject||!description)return res.status(400).json({error:'Subject and description are required'});if(subject.length>120||description.length>3000)return res.status(400).json({error:'Subject must be 120 characters or fewer and description 3000 characters or fewer'});res.status(201).json({report:await Report.create({reporter:req.user._id,type,subject,description})});}));
app.get('/api/reports',authenticate,asyncRoute(async(req,res)=>res.json({items:await Report.find(req.user.role==='admin'?{}:{reporter:req.user._id}).sort({createdAt:-1})})));
app.patch('/api/reports/:id/status',authenticate,allow('admin'),asyncRoute(async(req,res)=>{if(!['open','reviewing','resolved'].includes(req.body.status))return res.status(400).json({error:'Status must be open, reviewing or resolved'});const adminNote=req.body.adminNote===undefined?undefined:String(req.body.adminNote).trim();if(adminNote?.length>1000)return res.status(400).json({error:'Admin note must be 1000 characters or fewer'});const update={status:req.body.status};if(adminNote!==undefined)update.adminNote=adminNote;const r=await Report.findByIdAndUpdate(req.params.id,{$set:update},{returnDocument:'after',runValidators:true});if(!r)return res.status(404).json({error:'Report not found'});res.json({report:r});}));

app.use((req,res)=>res.status(404).json({error:'Route not found'}));
app.use((err,req,res,next)=>{console.error(err);if(err instanceof multer.MulterError)return res.status(400).json({error:err.message});if(err.name==='ValidationError')return res.status(400).json({error:err.message});if(err.code===11000)return res.status(409).json({error:'A record with that value already exists'});res.status(500).json({error:'Internal server error'});});
export default app;
