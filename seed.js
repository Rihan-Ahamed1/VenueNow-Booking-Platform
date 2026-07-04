// seed.js
const mongoose = require('mongoose');
require('dotenv').config();

const MONGO_URI = process.env.MONGO_URI;

// Same schema as your server.js
const HallSchema = new mongoose.Schema({
    id: { type: Number, required: true, unique: true },
    name: { type: String, required: true },
    location: String,
    capacity: Number,
    contact: String,
    bookedDates: [String]
});
const Hall = mongoose.model('Hall', HallSchema);

// The data you provided
const hallsData = [
  { "id": 1, "name": "Sri Krishna Kalyana Mantapa", "location": "Davanagere", "capacity": 500, "contact": "9876543210", "bookedDates": ["2025-10-25"] },
  { "id": 2, "name": "Mangala Kalyana Mantapa", "location": "Davanagere", "capacity": 600, "contact": "9876500001", "bookedDates": [] },
  { "id": 3, "name": "Shree Ganesh Convention Hall", "location": "Davanagere", "capacity": 800, "contact": "9876500002", "bookedDates": [] },
  { "id": 4, "name": "Sai Palace Kalyana Mantapa", "location": "Davanagere", "capacity": 450, "contact": "9876500003", "bookedDates": [] },
  { "id": 5, "name": "Raghavendra Bhavana", "location": "Davanagere", "capacity": 350, "contact": "9876500004", "bookedDates": [] },
  { "id": 6, "name": "Meenakshi Kalyana Mandira", "location": "Davanagere", "capacity": 700, "contact": "9876500005", "bookedDates": [] },
  { "id": 7, "name": "Vishnu Priya Convention Center", "location": "Davanagere", "capacity": 900, "contact": "9876500006", "bookedDates": [] },
  { "id": 8, "name": "Sharavathi Kalyana Mantapa", "location": "Davanagere", "capacity": 400, "contact": "9876500007", "bookedDates": [] },
  { "id": 9, "name": "Lakshmi Narayana Bhavana", "location": "Davanagere", "capacity": 550, "contact": "9876500008", "bookedDates": [] },
  { "id": 10, "name": "Chandana Convention Hall", "location": "Davanagere", "capacity": 1000, "contact": "9876500009", "bookedDates": [] }
];

mongoose.connect(MONGO_URI)
    .then(async () => {
        console.log("✅ Connected to MongoDB.");
        // Clear existing halls to prevent duplicates
        await Hall.deleteMany({});
        console.log("🗑️ Cleared old halls.");
        
        // Insert new halls
        await Hall.insertMany(hallsData);
        console.log("🎉 Successfully added all 10 halls to the database!");
        
        process.exit();
    })
    .catch(err => {
        console.error("❌ Error connecting or seeding:", err);
        process.exit(1);
    });