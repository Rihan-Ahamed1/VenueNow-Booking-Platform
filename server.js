const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
require('dotenv').config(); 

const app = express();

// --- Configuration ---
const PORT = process.env.PORT || 8000; 
const MONGO_URI = process.env.MONGO_URI; 

// Middleware
app.use(express.json());
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

// --- Date Validation Helpers ---
function todayISO() {
  return new Date().toISOString().split('T')[0];
}
function maxAdvanceISO(years = 1) {
  const d = new Date();
  d.setFullYear(d.getFullYear() + years);
  return d.toISOString().split('T')[0];
}
function isValidBookingDate(dateStr) {
  const today = todayISO();
  const max = maxAdvanceISO(1); // 1 year in advance
  if (dateStr < today) {
    return { valid: false, message: 'Cannot book a past date.' };
  }
  if (dateStr > max) {
    return { valid: false, message: `Cannot book more than 1 year in advance (max: ${max})` };
  }
  return { valid: true };
}

// --- 1. Mongoose Connection ---
if (!MONGO_URI) {
    console.error("❌ Mongoose Error: MONGO_URI is not set in the .env file!");
    process.exit(1);
}
mongoose.connect(MONGO_URI)
    .then(() => console.log("✅ MongoDB connected successfully"))
    .catch((err) => {
        console.error("❌ MongoDB connection error:", err);
        process.exit(1); 
    });

// --- 2. Mongoose Schemas ---

// --- HALL SCHEMA ---
const HallSchema = new mongoose.Schema({
    id: { type: Number, required: true, unique: true },
    name: { type: String, required: true },
    location: String,
    capacity: Number,
    contact: String,
    bookedDates: [String]
});

// --- BOOKING SCHEMA ---
const BookingSchema = new mongoose.Schema({
    hallId: { type: Number, required: true },
    date: { type: String, required: true },
    status: { type: String, default: 'booked' },
    services: [String],
    price: { type: Number, default: 15000 },
    paymentStatus: { type: String, default: 'Pending' }
});

// --- 3. Mongoose Models ---
const Hall = mongoose.model('Hall', HallSchema);
const Booking = mongoose.model('Booking', BookingSchema);

// --- 4. API Endpoints ---

// --- HALL ROUTES ---
app.get('/api/halls', async (req, res) => {
    try {
        const halls = await Hall.find({}, { _id: 0 }).lean();
        res.json(halls);
    } catch (e) {
        res.status(500).json({ error: "Failed to fetch halls." });
    }
});

app.get('/api/availability', async (req, res) => {
    const date = req.query.date;
    if (!date) return res.status(400).json({ error: 'Missing date' });

    try {
        const bookedBookings = await Booking.find({ date: date }).lean();
        const bookedHallIds = new Set(bookedBookings.map(b => b.hallId));
        
        const halls = await Hall.find({ id: { $nin: Array.from(bookedHallIds) } }, { _id: 0 }).lean();

        res.json({ date, totalHalls: await Hall.countDocuments(), availableCount: halls.length, halls });
    } catch (e) {
        res.status(500).json({ error: "Failed to check availability." });
    }
});

// --- BOOKING ROUTES ---
app.post('/api/availability', async (req, res) => {
    let { hallId, date, services } = req.body; 
    hallId = Number(hallId);

    if (!hallId || !date) return res.status(400).json({ error: 'hallId and date required' });
    const dateValidation = isValidBookingDate(date);
    if (!dateValidation.valid) return res.status(400).json({ ok: false, error: dateValidation.message });

    try {
        const hallExists = await Hall.findOne({ id: hallId });
        if (!hallExists) return res.status(404).json({ error: 'Hall not found' });

        const existingBooking = await Booking.findOne({ hallId: hallId, date: date });
        if (existingBooking) return res.status(409).json({ ok: false, error: 'Hall is already booked for this date.' });

        const newBooking = new Booking({ 
            hallId, 
            date, 
            services, 
            status: 'booked'
        });
        const savedBooking = await newBooking.save();

        await Hall.updateOne({ id: hallId }, { $addToSet: { bookedDates: date } });
        res.json({ ok: true, id: savedBooking._id });
    } catch (e) {
        res.status(500).json({ error: "Failed to add booking: " + e.message });
    }
});

app.delete('/api/availability/:id', async (req, res) => {
    const id = req.params.id;

    try {
        const deletedBooking = await Booking.findOneAndDelete({ _id: id });

        if (!deletedBooking) {
            return res.status(404).json({ error: 'Booking not found.' });
        }

        await Hall.updateOne(
            { id: deletedBooking.hallId },
            { $pull: { bookedDates: deletedBooking.date } }
        );

        res.json({ ok: true });
    } catch (e) {
        res.status(400).json({ error: "Invalid booking ID format." });
    }
});

app.delete('/api/availability', async (req, res) => {
    try {
        const allBookings = await Booking.find({});
        for (const booking of allBookings) {
            await Hall.updateOne(
                { id: booking.hallId }, 
                { $pull: { bookedDates: booking.date } }
            );
        }
        await Booking.deleteMany({});
        res.json({ ok: true });
    } catch (e) {
        res.status(500).json({ error: "Failed to cancel all bookings." });
    }
});

app.get('/bookings', async (req, res) => {
    try {
        const today = todayISO();
        
        const bookings = await Booking.find({ 
            date: { $gte: today } 
        }).lean();
        
        const halls = await Hall.find({}, { id: 1, name: 1 }).lean();
        const hallMap = new Map(halls.map(h => [h.id, h.name]));
        
        const mappedBookings = bookings.map(b => ({
            id: b._id,
            hallId: b.hallId,
            hallName: hallMap.get(b.hallId) || 'Unknown Hall',
            bookingDate: b.date,
            services: b.services,
            price: b.price,
            paymentStatus: b.paymentStatus
        }));

        mappedBookings.sort((a,b)=> new Date(a.bookingDate) - new Date(b.bookingDate));
        res.json(mappedBookings);
    } catch (e) {
        res.status(500).json({ error: "Failed to fetch bookings." });
    }
});

app.put('/api/availability/:id', async (req, res) => {
    const id = req.params.id;
    const { date: newDate } = req.body;
    
    if (!newDate) return res.status(400).json({ ok: false, error: 'New date is required.' });
    const dateValidation = isValidBookingDate(newDate);
    if (!dateValidation.valid) return res.status(400).json({ ok: false, error: dateValidation.message });

    try {
        const oldBooking = await Booking.findOne({ _id: id });
        if (!oldBooking) return res.status(404).json({ ok: false, error: 'Booking not found.' });
        
        const oldDate = oldBooking.date;
        const hallId = oldBooking.hallId;

        await Booking.updateOne({ _id: id }, { $set: { date: newDate } });
        await Hall.updateOne({ id: hallId }, { $pull: { bookedDates: oldDate } });
        await Hall.updateOne({ id: hallId }, { $addToSet: { bookedDates: newDate } });

        res.json({ ok: true, message: 'Booking updated successfully.' });
    } catch (e) {
        res.status(400).json({ ok: false, error: "Failed to update booking." });
    }
});

app.put('/api/bookings/:id/pay', async (req, res) => {
    const id = req.params.id;
    try {
        const updateResult = await Booking.updateOne(
            { _id: id },
            { $set: { paymentStatus: 'Paid' } }
        );

        if (updateResult.matchedCount === 0) return res.status(404).json({ ok: false, error: 'Booking not found.' });
        res.json({ ok: true, message: 'Payment status updated to Paid.' });
    } catch (e) {
        res.status(400).json({ ok: false, error: "Failed to update payment." });
    }
});

// Start server
mongoose.connection.once('open', () => {
    app.listen(PORT, () => console.log(`✅ Server running at http://localhost:${PORT}`));
});