'use strict';

const { GoogleGenerativeAI } = require('@google/generative-ai');
const AppError = require('../utils/AppError');

// Initialize the Google Generative AI client
// The user must provide this key in their .env
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || 'MISSING_KEY');

// We use the flash model for speed and lower cost. It supports both text and vision natively.
const model = genAI.getGenerativeModel({
  model: 'gemini-3.1-flash-lite',
  generationConfig: {
    temperature: 0.2, // Low temperature for deterministic JSON output
  }
});

const ACTIVE_CATEGORIES = ['grocery', 'fuel', 'other'];
const ALLOWED_UNITS = ['kg', 'litre', 'unit', 'g', 'ml'];

/**
 * Parses a natural language sentence into a structured JSON array of items.
 * @param {string} text - e.g. "I bought 2kg of rice and a notebook"
 * @returns {Promise<Array>} - Array of parsed item objects
 */
async function parseNaturalLanguage(text) {
  if (!process.env.GEMINI_API_KEY) {
    throw new AppError('Gemini API key is missing. Cannot parse input.', 500);
  }

  const prompt = `
    You are a carbon footprint tracking assistant.
    Extract all purchased or used items from the following text: "${text}"

    For each item, determine:
    1. A clean, singular item name (e.g., "notebook", "rice", "petrol").
    2. The quantity (must be a number).
    3. The unit. MUST be one of: ${ALLOWED_UNITS.join(', ')}. Guess if not explicitly stated (e.g., a notebook is 1 'unit').
    4. The category. MUST be one of: ${ACTIVE_CATEGORIES.join(', ')}.

    Output strictly as a JSON array of objects. Do not include any markdown formatting or extra text.
    Example: [{"item_key": "rice", "quantity": 2, "unit": "kg", "category": "grocery"}]
  `;

  try {
    const result = await model.generateContent(prompt);
    const responseText = result.response.text().trim().replace(/```json/g, '').replace(/```/g, '');
    const parsedArray = JSON.parse(responseText);
    // Robust mapping just in case LLM outputs 'item' instead of 'item_key'
    return parsedArray.map(obj => ({
      ...obj,
      item_key: obj.item_key || obj.item || 'unknown_item'
    }));
  } catch (err) {
    console.error('[LLM Error] parseNaturalLanguage:', err);
    throw new AppError('Failed to parse input using AI.', 500);
  }
}

/**
 * Parses an image buffer (receipt) into a structured JSON array of items.
 * @param {Buffer} imageBuffer 
 * @param {string} mimeType - e.g., 'image/jpeg', 'image/png'
 * @returns {Promise<Array>}
 */
async function extractReceiptData(imageBuffer, mimeType) {
  if (!process.env.GEMINI_API_KEY) {
    throw new AppError('Gemini API key is missing. Cannot process receipt.', 500);
  }

  const prompt = `
    You are a carbon footprint tracking assistant.
    Read this receipt image and extract all purchased items.

    For each item, determine:
    1. A clean, singular item name. Clean up weird abbreviations if possible.
    2. The quantity purchased (must be a number). If missing, assume 1.
    3. The unit. MUST be one of: ${ALLOWED_UNITS.join(', ')}. Guess if not stated (e.g. 'unit' for most packaged goods).
    4. The category. MUST be one of: ${ACTIVE_CATEGORIES.join(', ')}.

    Output strictly as a JSON array of objects. Do not include any markdown formatting or extra text. item_key value should be in lower case.
    Example: [{"item_key": "milk", "quantity": 1, "unit": "litre", "category": "grocery"}]
  `;

  const imageParts = [
    {
      inlineData: {
        data: imageBuffer.toString("base64"),
        mimeType
      }
    }
  ];

  try {
    const result = await model.generateContent([prompt, ...imageParts]);
    const responseText = result.response.text().trim().replace(/```json/g, '').replace(/```/g, '');
    const parsedArray = JSON.parse(responseText);
    // Robust mapping just in case LLM outputs 'item' instead of 'item_key'
    return parsedArray.map(obj => ({
      ...obj,
      item_key: obj.item_key || obj.item || 'unknown_item'
    }));
  } catch (err) {
    console.error('[LLM Error] extractReceiptData:', err);
    throw new AppError('Failed to extract data from receipt image using AI.', 500);
  }
}

/**
 * Estimates the carbon footprint for an unknown item.
 * @param {string} item - The item name (e.g., "jeans", "notebook")
 * @param {string} unit - The unit (e.g., "unit", "kg")
 * @returns {Promise<number>} - The estimated CO2e in kg per unit
 */
async function estimateEmissionFactor(item, unit) {
  if (!process.env.GEMINI_API_KEY) {
    // Fallback if no key
    return 0.5;
  }

  const prompt = `
    Estimate the lifecycle carbon footprint (in kg CO2e) for 1 ${unit} of "${item}".
    Make your best educated guess based on average global data.
    Output strictly a single JSON object containing only the key "co2e_per_unit" mapped to a number.
    Do not include markdown.
    Example: {"co2e_per_unit": 12.5}
  `;

  try {
    const result = await model.generateContent(prompt);
    const responseText = result.response.text().trim().replace(/```json/g, '').replace(/```/g, '');
    const data = JSON.parse(responseText);
    return data.co2e_per_unit || 0.5;
  } catch (err) {
    console.error('[LLM Error] estimateEmissionFactor:', err);
    return 0.5; // Safe fallback so app doesn't crash
  }
}

/**
 * Generates a personalized eco-tip based on the user's highest impact category.
 * @param {string} category - e.g., "fuel"
 * @param {string} severity - 'high' | 'normal' | 'zero'
 * @returns {Promise<string>}
 */
async function generateSuggestion(category, severity) {
  if (!process.env.GEMINI_API_KEY) {
    return `Your top footprint category is ${category}. Try to reduce it next week!`;
  }

  const prompt = `
    You are an encouraging sustainability coach.
    The user's highest carbon footprint category this week was: "${category}".
    The severity of their spending relative to their budget is: "${severity}".

    Provide a short, 2-sentence actionable tip to help them reduce their impact in this specific category next week.
    Keep the tone friendly, practical, and non-judgmental. Do not use markdown.
  `;

  try {
    // Higher temp for more creative text
    const chatModel = genAI.getGenerativeModel({ model: 'gemini-3.1-flash-lite', generationConfig: { temperature: 0.7 } });
    const result = await chatModel.generateContent(prompt);
    return result.response.text().trim();
  } catch (err) {
    console.error('[LLM Error] generateSuggestion:', err);
    return `Your top footprint category is ${category}. Try to reduce it next week!`;
  }
}

module.exports = {
  parseNaturalLanguage,
  extractReceiptData,
  estimateEmissionFactor,
  generateSuggestion
};
