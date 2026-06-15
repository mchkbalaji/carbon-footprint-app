'use strict';

/**
 * Seed Script — populates EmissionFactor and ComparisonReference collections.
 *
 * Usage:
 *   npm run seed
 *   node scripts/seed.js
 *
 * This script is IDEMPOTENT: it drops existing records and re-inserts from seed files.
 * Safe to run multiple times.
 *
 * WARNING: This will DELETE all existing EmissionFactor and ComparisonReference documents.
 * It does NOT affect User, Activity, MonthlyRecord, or WrappedReport data.
 */

require('dotenv').config();

const mongoose = require('mongoose');
const path = require('path');
const EmissionFactor = require('../models/EmissionFactor');
const ComparisonReference = require('../models/ComparisonReference');

// Load seed data
const emissionFactorsSeed = require('../data/emission_factors.seed.json');
const comparisonReferencesSeed = require('../data/comparison_reference_values.seed.json');

/**
 * Removes _comment fields that are documentation-only (not part of schema).
 *
 * @param {object[]} arr
 * @returns {object[]}
 */
function stripComments(arr) {
  return arr.map(({ _comment, ...rest }) => rest); // eslint-disable-line no-unused-vars
}

async function seed() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('❌ MONGODB_URI is not set. Create a .env file from .env.example.');
    process.exit(1);
  }

  console.log('🌱 Connecting to MongoDB…');

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 15_000 });
    console.log('✅ Connected to MongoDB');

    // ── Seed EmissionFactors ──────────────────────────────────────────────────
    console.log('\n⏳ Seeding EmissionFactors…');
    await EmissionFactor.deleteMany({});

    const cleanFactors = stripComments(emissionFactorsSeed);
    const insertedFactors = await EmissionFactor.insertMany(cleanFactors, { ordered: false });
    console.log(`✅ Inserted ${insertedFactors.length} EmissionFactor documents`);

    // Print summary by category
    const groceries = insertedFactors.filter((f) => f.category === 'grocery');
    const fuels = insertedFactors.filter((f) => f.category === 'fuel');
    console.log(`   → ${groceries.length} groceries: ${groceries.map((f) => f.item_key).join(', ')}`);
    console.log(`   → ${fuels.length} fuels: ${fuels.map((f) => f.item_key).join(', ')}`);

    // ── Seed ComparisonReferences ─────────────────────────────────────────────
    console.log('\n⏳ Seeding ComparisonReferences…');
    await ComparisonReference.deleteMany({});

    const cleanRefs = stripComments(comparisonReferencesSeed);
    const insertedRefs = await ComparisonReference.insertMany(cleanRefs, { ordered: false });
    console.log(`✅ Inserted ${insertedRefs.length} ComparisonReference documents`);
    insertedRefs.forEach((r) =>
      console.log(`   → ${r.label}: ${r.co2e_value} kgCO2e ${r.unit_description}`)
    );

    console.log('\n🎉 Seeding complete! Database is ready.\n');
  } catch (err) {
    console.error('❌ Seeding failed:', err.message);
    if (err.writeErrors) {
      err.writeErrors.forEach((we) =>
        console.error(`   → ${we.errmsg}`)
      );
    }
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('🔌 Disconnected from MongoDB');
  }
}

seed();
