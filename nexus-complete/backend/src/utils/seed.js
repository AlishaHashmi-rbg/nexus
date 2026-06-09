require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const { Wallet } = require('../models/Payment');
const Meeting = require('../models/Meeting');

const seed = async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/nexus');
  console.log('Connected to DB');

  await User.deleteMany({});
  await Wallet.deleteMany({});
  await Meeting.deleteMany({});

  const investors = await User.create([
    {
      name: 'Alexandra Chen',
      email: 'investor1@nexus.dev',
      password: 'Password123!',
      role: 'investor',
      bio: 'Serial investor with 15 years in tech and fintech. Portfolio includes 20+ startups.',
      location: 'San Francisco, CA',
      investmentInterests: ['SaaS', 'FinTech', 'AI'],
      investmentStage: ['Seed', 'Series A'],
      minimumInvestment: '$50,000',
      maximumInvestment: '$500,000',
      preferredIndustries: ['Technology', 'Finance', 'Healthcare'],
      totalInvestments: 12
    },
    {
      name: 'Marcus Johnson',
      email: 'investor2@nexus.dev',
      password: 'Password123!',
      role: 'investor',
      bio: 'Former Goldman Sachs VP. Now angel investing in climate tech and deep tech.',
      location: 'New York, NY',
      investmentInterests: ['ClimaTech', 'DeepTech', 'Biotech'],
      investmentStage: ['Pre-Seed', 'Seed'],
      minimumInvestment: '$25,000',
      maximumInvestment: '$250,000',
      preferredIndustries: ['Climate', 'Biotech', 'Energy'],
      totalInvestments: 8
    }
  ]);

  const entrepreneurs = await User.create([
    {
      name: 'Priya Sharma',
      email: 'entrepreneur1@nexus.dev',
      password: 'Password123!',
      role: 'entrepreneur',
      bio: 'CEO of HealthAI. Building AI-powered diagnostics for rural healthcare.',
      location: 'Austin, TX',
      startupName: 'HealthAI',
      pitchSummary: 'We use computer vision and ML to provide instant diagnostics in resource-limited settings. 10K patients served, 94% accuracy.',
      fundingNeeded: '$2,000,000',
      industry: 'Healthcare',
      foundedYear: 2022,
      teamSize: 8
    },
    {
      name: 'James Okonkwo',
      email: 'entrepreneur2@nexus.dev',
      password: 'Password123!',
      role: 'entrepreneur',
      bio: 'Building the future of supply chain transparency with blockchain.',
      location: 'Chicago, IL',
      startupName: 'ChainView',
      pitchSummary: 'Real-time supply chain visibility platform for enterprise. $200K MRR. 15 Fortune 500 pilots.',
      fundingNeeded: '$5,000,000',
      industry: 'Logistics',
      foundedYear: 2021,
      teamSize: 14
    }
  ]);

  // Create wallets with seed balances
  for (const user of [...investors, ...entrepreneurs]) {
    await Wallet.create({ user: user._id, balance: Math.floor(Math.random() * 10000) + 1000 });
  }

  const now = new Date();
  await Meeting.create([
    {
      title: 'HealthAI Pitch Review',
      description: 'First meeting to review the HealthAI pitch deck and Q3 traction.',
      organizer: investors[0]._id,
      attendees: [entrepreneurs[0]._id],
      startTime: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000),
      endTime: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000 + 60 * 60 * 1000),
      status: 'accepted',
      meetingType: 'video'
    },
    {
      title: 'ChainView Due Diligence',
      description: 'Deep dive into financials and technical architecture.',
      organizer: investors[1]._id,
      attendees: [entrepreneurs[1]._id],
      startTime: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000),
      endTime: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000 + 90 * 60 * 1000),
      status: 'pending',
      meetingType: 'video'
    }
  ]);

  console.log('✅ Seed complete!');
  console.log('\nTest accounts:');
  console.log('  Investor:     investor1@nexus.dev  /  Password123!');
  console.log('  Investor:     investor2@nexus.dev  /  Password123!');
  console.log('  Entrepreneur: entrepreneur1@nexus.dev  /  Password123!');
  console.log('  Entrepreneur: entrepreneur2@nexus.dev  /  Password123!');

  process.exit(0);
};

seed().catch(err => { console.error(err); process.exit(1); });
