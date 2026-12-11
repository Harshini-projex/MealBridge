import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../app.js';
import { User, Donation, Report } from '../models/index.js';

test('health route responds with API status', async () => {
  const response=await request(app).get('/api/health');
  assert.equal(response.status,200);
  assert.equal(response.body.ok,true);
});

test('profile route requires a bearer token', async () => {
  const response=await request(app).get('/api/users/profile');
  assert.equal(response.status,401);
  assert.equal(response.body.error,'Authentication required');
});

test('report creation requires authentication', async () => {
  const response=await request(app).post('/api/reports').send({type:'complaint',subject:'Pickup issue',description:'Please review this collection.'});
  assert.equal(response.status,401);
});

test('report status updates require administrator authentication', async () => {
  const response=await request(app).patch('/api/reports/507f1f77bcf86cd799439011/status').send({status:'resolved'});
  assert.equal(response.status,401);
});

test('unknown API routes return a JSON 404', async () => {
  const response=await request(app).get('/api/not-a-route');
  assert.equal(response.status,404);
  assert.equal(response.body.error,'Route not found');
});

test('new user model allows an organization without coordinates', async () => {
  const user=new User({name:'Demo',organizationName:'Example Org',email:'demo@example.org',passwordHash:'hash',role:'donor'});
  await assert.doesNotReject(user.validate());
  assert.equal(user.location,undefined);
});

test('GeoJSON location requires exactly two coordinates', async () => {
  const user=new User({name:'Demo',organizationName:'Example Org',email:'geo@example.org',passwordHash:'hash',role:'donor',location:{type:'Point',coordinates:[10]}});
  await assert.rejects(user.validate());
});

test('donation model rejects non-positive quantities', async () => {
  const donation=new Donation({title:'Example food',category:'Bakery',quantity:-1,availableQuantity:-1,unit:'boxes',preparationDate:new Date(),deadline:new Date(Date.now()+3600000),pickupAddress:'1 Main Street'});
  await assert.rejects(donation.validate());
});

test('report model persists typed feedback and validates type and subject', async () => {
  const report=new Report({reporter:'507f1f77bcf86cd799439011',type:'complaint',subject:'Pickup issue',description:'Please review this collection.'});
  await assert.doesNotReject(report.validate());
  assert.equal(report.status,'open');
  const invalid=new Report({reporter:'507f1f77bcf86cd799439011',type:'other',subject:'',description:'Details'});
  await assert.rejects(invalid.validate());
});
