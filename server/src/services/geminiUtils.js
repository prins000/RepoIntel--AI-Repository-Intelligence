/**
 * Gemini API Utility Functions
 * Handles response format differences across SDK versions.
 */

/**
 * Extract text from a Gemini generateContent response.
 * Handles both the `.text` getter (newer SDK) and raw candidates format.
 * @param {Object} response - The response from ai.models.generateContent()
 * @returns {string} The generated text
 */
export function extractText(response) {
  // Try the .text getter first (newer SDK versions)
  if (typeof response.text === 'string') {
    return response.text;
  }

  // Fall back to candidates format
  if (response.candidates?.[0]?.content?.parts?.[0]?.text) {
    return response.candidates[0].content.parts[0].text;
  }

  // Try concatenating all parts
  if (response.candidates?.[0]?.content?.parts) {
    return response.candidates[0].content.parts
      .map((p) => p.text || '')
      .join('');
  }

  console.warn('⚠️  Could not extract text from Gemini response:', Object.keys(response));
  return '';
}

/**
 * Extract embedding values from a Gemini embedContent response.
 * Handles both singular (embedding) and plural (embeddings) formats.
 * @param {Object} response - The response from ai.models.embedContent()
 * @returns {number[]} The embedding values
 */
export function extractEmbedding(response) {
  // Try singular format: response.embedding.values
  if (response.embedding?.values) {
    return response.embedding.values;
  }

  // Try plural format: response.embeddings[0].values
  if (response.embeddings?.[0]?.values) {
    return response.embeddings[0].values;
  }

  // Try if embedding itself is an array
  if (Array.isArray(response.embedding)) {
    return response.embedding;
  }

  throw new Error('Could not extract embedding values from Gemini API response');
}
