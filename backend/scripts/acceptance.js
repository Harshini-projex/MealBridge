import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

const base=(process.env.TEST_API_URL||`http://localhost:${process.env.PORT||5000}/api`).replace(/\/$/,'');
const stamp=`${Date.now()}-${randomBytes(3).toString('hex')}`;
const password=`Audit-${randomBytes(12).toString('hex')}!`;
const emails={donor:`audit-donor-${stamp}@example.invalid`,ngo:`audit-ngo-${stamp}@example.invalid`};
const checks=[];
async function call(method,path,{token,body,expected=200,query}={}){
  const url=new URL(`${base}${path}`);if(query)for(const [k,v] of Object.entries(query))if(v!==undefined&&v!=='')url.searchParams.set(k,String(v));
  const response=await fetch(url,{method,headers:{...(token?{Authorization:`Bearer ${token}`} :{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const text=await response.text();let data;try{data=text?JSON.parse(text):{}}catch{data={raw:text}}
  assert.equal(response.status,expected,`${method} ${url.pathname}: expected ${expected}, got ${response.status}: ${JSON.stringify(data)}`);
  checks.push(`${method} ${url.pathname} → ${response.status}`);return data;
}
async function login(email,pw){return (await call('POST','/auth/login',{body:{email,password:pw}})).token}
const future=(hours)=>new Date(Date.now()+hours*3600000).toISOString();

assert.ok(process.env.ADMIN_EMAIL&&process.env.ADMIN_PASSWORD,'Configure ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env');
await call('GET','/health');
const donorReg=await call('POST','/auth/register',{expected:201,body:{name:'Aarav Rao',organizationName:`Bengaluru Community Kitchen ${stamp}`,email:emails.donor,password,role:'donor',phone:'+91 98765 43110',address:'Indiranagar, Bengaluru, Karnataka',donorType:'Restaurant',latitude:12.9784,longitude:77.6408}});
const ngoReg=await call('POST','/auth/register',{expected:201,body:{name:'Meera Nair',organizationName:`Bengaluru Seva Trust ${stamp}`,email:emails.ngo,password,role:'ngo',phone:'+91 98765 43111',address:'Ulsoor, Bengaluru, Karnataka',registrationNumber:`AUDIT-${stamp}`,verificationDocumentUrl:'https://example.org/ngo-registration.pdf',preferredCategories:['Cooked Meals'],serviceArea:'Bengaluru, Karnataka',collectionCapacity:30,latitude:12.981,longitude:77.62}});
let donor=await login(emails.donor,password),ngo=await login(emails.ngo,password),admin=await login(process.env.ADMIN_EMAIL,process.env.ADMIN_PASSWORD);
await call('GET','/users/profile',{token:donor});
const registeredNgoProfile=await call('GET','/users/profile',{token:ngo});assert.deepEqual(registeredNgoProfile.user.preferredCategories,['Cooked Meals'],'Registration preferences persist in MongoDB');assert.equal(registeredNgoProfile.user.verificationDocumentUrl,'https://example.org/ngo-registration.pdf');assert.ok(registeredNgoProfile.user.location?.coordinates?.length===2,'Registration coordinates persist for distance matching');checks.push('NGO preferences, document URL and location persist');
await call('PUT','/users/profile',{token:ngo,body:{preferredCategories:['Cooked Meals','Bakery'],serviceArea:'Bengaluru, Karnataka',collectionCapacity:30}});

const donation=await call('POST','/donations',{token:donor,expected:201,body:{title:`Bengaluru community meal trays ${stamp}`,description:'Prepared test meals for the end-to-end audit.',category:'Cooked Meals',quantity:12,unit:'meals',preparationDate:future(-1),deadline:future(72),foodType:'vegetarian',pickupAddress:'Indiranagar, Bengaluru, Karnataka',latitude:12.9784,longitude:77.6408,instructions:'Illustrative Bengaluru listing; vegetarian.'}});
const donationId=donation.donation._id;
await call('POST','/requests',{token:ngo,expected:403,body:{donationId,requestedQuantity:8,beneficiaries:12,pickupDate:future(24),pickupTime:'16:00'}});
await call('PATCH',`/admin/ngos/${ngoReg.user.id}/verify`,{token:admin});
const matches=await call('GET','/donations/recommended',{token:ngo});assert.ok(matches.items.some(x=>String(x.donation._id)===String(donationId)),'Matching includes the audit donation');checks.push('weighted matching includes suitable donation');
const nearbyMatches=await call('GET','/donations/recommended',{token:ngo,query:{search:`Bengaluru community meal trays ${stamp}`,category:'Cooked Meals',foodType:'vegetarian',minQuantity:10,maxQuantity:12,maxDistance:25,sort:'nearest',page:1,limit:5}});assert.ok(nearbyMatches.items.some(x=>String(x.donation._id)===String(donationId)),'Filtered nearest recommendations include the audit donation');assert.ok(nearbyMatches.items[0].distanceKm!=null,'Recommendation includes computed distance');checks.push('recommendations honor location and filters');
const discovered=await call('GET','/donations',{token:ngo,query:{search:`Bengaluru community meal trays ${stamp}`,category:'Cooked Meals',foodType:'vegetarian',minQuantity:10,maxQuantity:12,maxDistance:25,sort:'nearest',page:1,limit:5}});
assert.ok(discovered.items.some(x=>String(x._id)===String(donationId)),'Search, filters, geo-radius and nearest sort include the audit donation');checks.push('search/category/food/quantity/distance filters');
const request=await call('POST','/requests',{token:ngo,expected:201,body:{donationId,requestedQuantity:8,beneficiaries:12,pickupDate:future(24),pickupTime:'16:00',message:'Acceptance workflow pickup request.'}});
await call('POST','/requests',{token:ngo,expected:409,body:{donationId,requestedQuantity:1,beneficiaries:1,pickupDate:future(24)}});
const incoming=await call('GET','/requests/incoming',{token:donor});assert.ok(incoming.items.some(x=>String(x._id)===String(request.request._id)),'Donor sees the NGO request');
await call('PATCH',`/requests/${request.request._id}/approve`,{token:donor});
const donorPickups=await call('GET','/pickups/my-pickups',{token:donor});const pickup=donorPickups.items.find(x=>String(x.request?._id||x.request)===String(request.request._id));assert.ok(pickup,'Approval creates the shared pickup');
await call('PATCH',`/pickups/${pickup._id}/schedule`,{token:donor,body:{scheduledDate:future(26),scheduledTime:'18:00'}});
await call('PATCH',`/pickups/${pickup._id}/confirm-collection`,{token:donor,body:{collectedQuantity:8},expected:403});
await call('PATCH',`/pickups/${pickup._id}/confirm-collection`,{token:ngo,body:{collectedQuantity:8},expected:200});
await call('GET','/donations',{token:ngo,query:{search:`Bengaluru community meal trays ${stamp}`,page:1,limit:5}}).then(r=>{assert.ok(!r.items.some(x=>String(x._id)===String(donationId)),'NGO no longer discovers its completed claim')});

const conflictDonation=await call('POST','/donations',{token:donor,expected:201,body:{title:`Bengaluru bakery surplus boxes ${stamp}`,category:'Bakery',quantity:8,unit:'boxes',preparationDate:future(-1),deadline:future(72),foodType:'vegetarian',pickupAddress:'Indiranagar, Bengaluru, Karnataka'}});
const secondNgo=await login('ngo2@mealbridge.local','MealBridgeDemo123!');
const claimA=await call('POST','/requests',{token:ngo,expected:201,body:{donationId:conflictDonation.donation._id,requestedQuantity:6,beneficiaries:6,pickupDate:future(24)}});
const claimB=await call('POST','/requests',{token:secondNgo,expected:201,body:{donationId:conflictDonation.donation._id,requestedQuantity:6,beneficiaries:6,pickupDate:future(24)}});
await call('PATCH',`/requests/${claimA.request._id}/approve`,{token:donor});
await call('PATCH',`/requests/${claimB.request._id}/approve`,{token:donor,expected:409});
const conflictDetails=await call('GET',`/donations/${conflictDonation.donation._id}`,{token:donor});assert.equal(conflictDetails.donation.availableQuantity,2,'Concurrent claims cannot over-allocate stock');checks.push('quantity reservation prevents over-claim');

donor=await login(emails.donor,password);ngo=await login(emails.ngo,password);
const donorList=await call('GET','/donations/my-donations',{token:donor,query:{search:`Bengaluru community meal trays ${stamp}`,page:1,limit:10}});assert.ok(donorList.items.some(x=>String(x._id)===String(donationId)),'Donation persists after fresh login');
const ngoRequests=await call('GET','/requests/my-requests',{token:ngo,query:{status:'completed',page:1,limit:10}});assert.ok(ngoRequests.items.some(x=>String(x._id)===String(request.request._id)),'Completed request persists after fresh login');
const ngoPickups=await call('GET','/pickups/my-pickups',{token:ngo});assert.ok(ngoPickups.items.some(x=>String(x._id)===String(pickup._id)&&x.status==='completed'),'Collection persists after fresh login');
const donorNotices=await call('GET','/notifications',{token:donor});assert.ok(donorNotices.items.some(x=>String(x.relatedId)===String(request.request._id)||String(x.relatedId)===String(pickup._id)),'Donor receives saved workflow notifications');
const ngoNotices=await call('GET','/notifications',{token:ngo});assert.ok(ngoNotices.items.some(x=>x.type==='approval'||x.type==='verification'),'NGO receives saved workflow notifications');
const donorAnalytics=await call('GET','/analytics/donor',{token:donor});assert.ok(donorAnalytics.totalDonations>=2,'Donor analytics include saved donations');
const ngoAnalytics=await call('GET','/analytics/ngo',{token:ngo});assert.ok(ngoAnalytics.completedCollections>=1&&ngoAnalytics.totalFoodCollected>=8,'NGO analytics reflect completed collection');
const adminAnalytics=await call('GET','/analytics/admin',{token:admin});assert.ok(adminAnalytics.totalUsers>=3&&adminAnalytics.totalDonations>=2,'Admin analytics reflect the workflow');
await call('GET',`/admin/users?search=${encodeURIComponent(emails.donor)}`,{token:admin});
await call('GET','/admin/donations',{token:admin});await call('GET','/admin/requests',{token:admin});
await call('GET','/admin/reports',{token:admin});const adminPickups=await call('GET','/admin/pickups',{token:admin});assert.ok(adminPickups.items.some(x=>String(x._id)===String(pickup._id)),'Admin pickup monitoring includes the completed workflow');
console.log(JSON.stringify({result:'PASS',checks:checks.length,donorEmail:emails.donor,ngoEmail:emails.ngo,donationIds:[donationId,conflictDonation.donation._id],requestIds:[request.request._id,claimA.request._id,claimB.request._id],checks},null,2));
