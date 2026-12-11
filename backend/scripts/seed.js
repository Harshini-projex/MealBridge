import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User, Donation, DonationRequest, Pickup, Notification } from '../models/index.js';

if(!process.env.MONGODB_URI||!process.env.JWT_SECRET)throw new Error('Set MONGODB_URI and JWT_SECRET in backend/.env before seeding.');
await mongoose.connect(process.env.MONGODB_URI);
const pw=await bcrypt.hash('MealBridgeDemo123!',12);
const admin=await User.findOneAndUpdate({email:process.env.ADMIN_EMAIL||'admin@mealbridge.local'},{$setOnInsert:{name:'MealBridge Admin',organizationName:'MealBridge Platform',email:process.env.ADMIN_EMAIL||'admin@mealbridge.local',passwordHash:await bcrypt.hash(process.env.ADMIN_PASSWORD||'ChangeMe123!',12),role:'admin',active:true}},{upsert:true,returnDocument:'after'});
const userData=[
 {name:'Ananya Rao',organizationName:'Namma Oota Cafe',email:'donor@mealbridge.local',role:'donor',phone:'+91 80 4000 1200',address:'Indiranagar, Bengaluru, Karnataka',location:{type:'Point',coordinates:[77.6408,12.9784]},donorType:'Restaurant'},
 {name:'Kiran Shetty',organizationName:'Indiranagar Millet Bakery',email:'bakery@mealbridge.local',role:'donor',phone:'+91 80 4000 1300',address:'Jayanagar, Bengaluru, Karnataka',location:{type:'Point',coordinates:[77.5833,12.9250]},donorType:'Bakery'},
 {name:'Meera Nair',organizationName:'Namma Seva Trust',email:'ngo@mealbridge.local',role:'ngo',phone:'+91 80 4000 2200',address:'Ulsoor, Bengaluru, Karnataka',location:{type:'Point',coordinates:[77.6200,12.9810]},registrationNumber:'DEMO-NGO-001',serviceArea:'Bengaluru, Karnataka',collectionCapacity:80,preferredCategories:['Cooked Meals','Bakery'],verificationStatus:'verified'},
 {name:'Ravi Kumar',organizationName:'Basavanagudi Community Kitchen',email:'ngo2@mealbridge.local',role:'ngo',phone:'+91 80 4000 2300',address:'Basavanagudi, Bengaluru, Karnataka',location:{type:'Point',coordinates:[77.5680,12.9430]},registrationNumber:'DEMO-NGO-002',serviceArea:'Bengaluru, Karnataka',collectionCapacity:45,preferredCategories:['Fruits','Vegetables'],verificationStatus:'verified'}
];
const people=[];for(const data of userData){const {email,...profile}=data;const u=await User.findOneAndUpdate({email},{$set:profile,$setOnInsert:{email,passwordHash:pw}},{upsert:true,returnDocument:'after'});people.push(u)}
const [donor,bakery,ngo]=people;
// Repair records created by earlier demo seeds in the same database. Keep their
// IDs and workflow history, but move the pickup points and names into Bengaluru.
await Donation.updateMany({donor:donor._id},{$set:{pickupAddress:donor.address,location:donor.location}});
await Donation.updateMany({donor:bakery._id},{$set:{pickupAddress:bakery.address,location:bakery.location}});
await Donation.updateOne({donor:donor._id,title:'Seasonal vegetable bowls'},{$set:{title:'Seasonal Bengaluru vegetable bowls',pickupAddress:donor.address,location:donor.location}});
await Donation.updateOne({donor:donor._id,title:'Bengaluru community lunch packs'},{$set:{title:'Bengaluru lemon rice lunch packs',pickupAddress:donor.address,location:donor.location}});
await Donation.updateOne({donor:bakery._id,title:'End-of-day bread basket'},{$set:{title:'Ragi and millet bakery basket',pickupAddress:bakery.address,location:bakery.location}});
const deadline=new Date(Date.now()+36*60*60*1000),prep=new Date(Date.now()-2*60*60*1000);
const d1=await Donation.findOneAndUpdate({donor:donor._id,title:'Seasonal Bengaluru vegetable bowls'},{$set:{pickupAddress:donor.address,location:donor.location},$setOnInsert:{donor:donor._id,title:'Seasonal Bengaluru vegetable bowls',description:'Fresh roasted vegetables, rice and herb dressing packed in individual portions.',category:'Cooked Meals',quantity:32,availableQuantity:20,unit:'meals',preparationDate:prep,deadline,foodType:'vegetarian',status:'available'}},{upsert:true,returnDocument:'after'});
const d2=await Donation.findOneAndUpdate({donor:bakery._id,title:'Ragi and millet bakery basket'},{$set:{pickupAddress:bakery.address,location:bakery.location},$setOnInsert:{donor:bakery._id,title:'Ragi and millet bakery basket',description:'Fresh ragi, millet and whole-wheat breads from a Bengaluru neighborhood bakery.',category:'Bakery',quantity:18,availableQuantity:18,unit:'boxes',preparationDate:prep,deadline:new Date(Date.now()+20*60*60*1000),foodType:'vegetarian',status:'available'}},{upsert:true,returnDocument:'after'});
await Donation.findOneAndUpdate({donor:donor._id,title:'Bengaluru lemon rice lunch packs'},{$set:{donor:donor._id,title:'Bengaluru lemon rice lunch packs',description:'Fresh lemon rice, seasonal vegetables and curd portions packed for a nearby community meal.',category:'Cooked Meals',quantity:30,availableQuantity:30,unit:'meals',preparationDate:prep,deadline:new Date(Date.now()+24*60*60*1000),foodType:'vegetarian',pickupAddress:donor.address,location:donor.location,status:'available'}},{upsert:true,returnDocument:'after'});
await Donation.findOneAndUpdate({donor:bakery._id,title:'Idli and sambar breakfast packs'},{$set:{donor:bakery._id,title:'Idli and sambar breakfast packs',description:'Freshly prepared vegetarian idli and sambar portions, packed for a nearby community meal.',category:'Cooked Meals',quantity:24,availableQuantity:24,unit:'meals',preparationDate:prep,deadline:new Date(Date.now()+18*60*60*1000),foodType:'vegetarian',pickupAddress:bakery.address,location:bakery.location,status:'available'}},{upsert:true,returnDocument:'after'});
async function keepSingleDemoListing(owner,title,keepId){
 const duplicates=await Donation.find({donor:owner._id,title,_id:{$ne:keepId},status:{$in:['available','requested']}}).select('_id');
 const duplicateIds=duplicates.map(item=>item._id);
 if(!duplicateIds.length)return;
 await DonationRequest.updateMany({donation:{$in:duplicateIds},status:'pending'},{$set:{status:'cancelled'}});
 await Donation.updateMany({_id:{$in:duplicateIds}},{$set:{status:'cancelled',availableQuantity:0}});
}
await keepSingleDemoListing(donor,'Seasonal Bengaluru vegetable bowls',d1._id);
await keepSingleDemoListing(donor,'Bengaluru lemon rice lunch packs',(await Donation.findOne({donor:donor._id,title:'Bengaluru lemon rice lunch packs'}))._id);
await keepSingleDemoListing(bakery,'Idli and sambar breakfast packs',(await Donation.findOne({donor:bakery._id,title:'Idli and sambar breakfast packs'}))._id);
let req=await DonationRequest.findOne({donation:d1._id,ngo:ngo._id});if(!req)req=await DonationRequest.create({donation:d1._id,ngo:ngo._id,requestedQuantity:12,beneficiaries:24,pickupDate:new Date(Date.now()+8*60*60*1000),pickupTime:'17:00',message:'We can collect this afternoon and distribute at our evening meal.',status:'pending'});
await Donation.updateOne({_id:d1._id},{$set:{status:'requested'}});
await Notification.updateOne({user:donor._id,type:'request',relatedId:req._id},{$setOnInsert:{user:donor._id,title:'New food request',message:'Namma Seva Trust requested Seasonal Bengaluru vegetable bowls',type:'request',relatedId:req._id}},{upsert:true});
await Donation.findByIdAndUpdate(d2._id,{$set:{availableQuantity:0,status:'completed'}});
let done=await DonationRequest.findOne({donation:d2._id,ngo:people[3]._id});if(!done)done=await DonationRequest.create({donation:d2._id,ngo:people[3]._id,requestedQuantity:18,beneficiaries:36,pickupDate:prep,pickupTime:'10:00',message:'Collected for today’s neighborhood pantry service.',status:'completed'});
await Pickup.updateOne({request:done._id},{$setOnInsert:{donation:d2._id,request:done._id,donor:bakery._id,ngo:people[3]._id,scheduledDate:prep,scheduledTime:'10:00',pickupAddress:bakery.address,status:'completed',collectedQuantity:18,confirmedAt:prep}},{upsert:true});
// Give persistent records created by previous acceptance runs India-relevant labels and locations.
const auditDonors=await User.find({email:/^audit-donor-.*@example\.invalid$/i});
const donorNames=['Bengaluru Community Kitchen','Namma Oota Meals','Annapoorna Food Partners','Green Plate Bengaluru'];
for(let i=0;i<auditDonors.length;i++){
 const account=auditDonors[i], location={type:'Point',coordinates:[77.6408,12.9784]};
 await User.updateOne({_id:account._id},{$set:{name:'Community Food Partner',organizationName:donorNames[i%donorNames.length],phone:'+91 98765 43210',address:'Indiranagar, Bengaluru, Karnataka',location}});
 // Prior acceptance runs leave test listings behind; keep their audit history,
 // but retire still-open fixtures so they do not crowd NGO recommendations.
 await Donation.updateMany({donor:account._id,title:/^(?:Audit |Bengaluru community meal trays(?: |$)|Bengaluru bakery surplus boxes(?: |$))/,status:{$in:['available','requested']}},{$set:{status:'cancelled',availableQuantity:0}});
 const donations=await Donation.find({donor:account._id,title:/^(?:Audit |Bengaluru community meal trays(?: |$)|Bengaluru bakery surplus boxes(?: |$))/});
 for(const donation of donations){
  const title=donation.title.startsWith('Audit quantity conflict')||donation.title.startsWith('Bengaluru bakery surplus boxes')?'Bengaluru bakery surplus boxes':'Bengaluru community meal trays';
  await Donation.updateOne({_id:donation._id},{$set:{title,pickupAddress:'Indiranagar, Bengaluru, Karnataka',location}});
 }
}
const auditNgos=await User.find({email:/^audit-ngo-.*@example\.invalid$/i});
const ngoNames=['Namma Seva Network','Annapoorna Community Trust','Bengaluru Food Support'];
for(let i=0;i<auditNgos.length;i++)await User.updateOne({_id:auditNgos[i]._id},{$set:{name:'Community Coordinator',organizationName:ngoNames[i%ngoNames.length],phone:'+91 98765 43211',address:'Ulsoor, Bengaluru, Karnataka',serviceArea:'Bengaluru, Karnataka',location:{type:'Point',coordinates:[77.62,12.981]}}});
console.log('MealBridge demo seed is ready.');
console.log(`Admin email: ${process.env.ADMIN_EMAIL||'admin@mealbridge.local'}; use the password configured in backend/.env.`);
console.log('Donor: donor@mealbridge.local / MealBridgeDemo123!');
console.log('NGO: ngo@mealbridge.local / MealBridgeDemo123!');
console.log('Sample location: Bengaluru, Karnataka. All sample coordinates are illustrative.');
await mongoose.disconnect();
