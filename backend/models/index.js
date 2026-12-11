import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const pointSchema = new Schema({ type: { type: String, enum: ['Point'], default: 'Point' }, coordinates: { type: [Number], required: true, validate: v => v.length === 2 } }, { _id: false });

const userSchema = new Schema({
  name: { type: String, required: true, trim: true }, organizationName: { type: String, required: true, trim: true }, email: { type: String, required: true, unique: true, lowercase: true, trim: true }, phone: String, passwordHash: { type: String, required: true, select: false }, role: { type: String, enum: ['donor','ngo','admin'], required: true }, address: String, location: { type: pointSchema, default: undefined },
  donorType: String, registrationNumber: String, verificationDocumentUrl: String, verificationStatus: { type: String, enum: ['pending','verified','rejected'], default: 'pending' }, serviceArea: String, collectionCapacity: { type: Number, default: 0 }, preferredCategories: [String], active: { type: Boolean, default: true }
}, { timestamps: true });
userSchema.index({ location: '2dsphere' });

const donationSchema = new Schema({ donor: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true }, title: { type: String, required: true }, description: String, category: { type: String, required: true, index: true }, quantity: { type: Number, required: true, min: 0 }, availableQuantity: { type: Number, required: true, min: 0 }, unit: { type: String, enum: ['meals','kilograms','boxes','packets'], required: true }, imageUrl: String, preparationDate: { type: Date, required: true }, deadline: { type: Date, required: true, index: true }, foodType: { type: String, enum: ['vegetarian','non-vegetarian'], default: 'vegetarian' }, pickupAddress: { type: String, required: true }, location: { type: pointSchema, default: undefined }, instructions: String, status: { type: String, enum: ['available','requested','approved','pickup_scheduled','collected','completed','expired','cancelled'], default: 'available', index: true } }, { timestamps: true });
donationSchema.index({ location: '2dsphere' });

const requestSchema = new Schema({ donation: { type: Schema.Types.ObjectId, ref: 'Donation', required: true, index: true }, ngo: { type: Schema.Types.ObjectId, ref: 'User', required: true }, requestedQuantity: { type: Number, min: 0, required: true }, beneficiaries: { type: Number, min: 1, required: true }, pickupDate: { type: Date, required: true }, pickupTime: String, message: String, status: { type: String, enum: ['pending','approved','rejected','cancelled','completed'], default: 'pending', index: true } }, { timestamps: true });
requestSchema.index({ donation: 1, ngo: 1, status: 1 });
requestSchema.index({ donation: 1, ngo: 1 }, { unique: true, partialFilterExpression: { status: { $in: ['pending','approved'] } } });
const pickupSchema = new Schema({ donation: { type: Schema.Types.ObjectId, ref: 'Donation', required: true }, request: { type: Schema.Types.ObjectId, ref: 'DonationRequest', required: true, unique: true }, donor: { type: Schema.Types.ObjectId, ref: 'User', required: true }, ngo: { type: Schema.Types.ObjectId, ref: 'User', required: true }, scheduledDate: Date, scheduledTime: String, pickupAddress: String, status: { type: String, enum: ['scheduled','collected','completed'], default: 'scheduled' }, collectedQuantity: Number, confirmedAt: Date }, { timestamps: true });
const notificationSchema = new Schema({ user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true }, title: String, message: String, type: String, relatedId: Schema.Types.ObjectId, readAt: Date }, { timestamps: true });
const activitySchema = new Schema({ actor: { type: Schema.Types.ObjectId, ref: 'User' }, action: String, entityType: String, entityId: Schema.Types.ObjectId, detail: Schema.Types.Mixed }, { timestamps: true });
const reportSchema = new Schema({ reporter: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true }, type: { type: String, enum: ['feedback','complaint'], default: 'feedback', required: true }, subject: { type: String, required: true, trim: true, maxlength: 120 }, description: { type: String, required: true, trim: true, maxlength: 3000 }, status: { type: String, enum: ['open','reviewing','resolved'], default: 'open', index: true }, adminNote: { type: String, trim: true, maxlength: 1000 } }, { timestamps: true });

export const User = model('User', userSchema);
export const Donation = model('Donation', donationSchema);
export const DonationRequest = model('DonationRequest', requestSchema);
export const Pickup = model('Pickup', pickupSchema);
export const Notification = model('Notification', notificationSchema);
export const ActivityLog = model('ActivityLog', activitySchema);
export const Report = model('Report', reportSchema);
