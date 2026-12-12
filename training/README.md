# Tiny prompt judge

Run `node training/train.js` from the project root to regenerate `public/weights.js` and `node --test test/judge.test.js` to check the score ranges. The seed is fixed. Training uses Node without external packages or data downloads.

The script creates 8,192 synthetic examples from the invented English prompts in `examples.js`. It assigns targets based on how each example was constructed. Complete requests, specific details, and varied over-the-top flourishes score well. Fragments, unrelated prompts, repetition, and gibberish score lower. The compact examples help keep the later rounds competitive. No player submissions are used.

The browser and server share the same 16 input features in `public/judge.js`. They include topic matches, word diversity, formatting, and categories of comic exaggeration. A 16-unit hidden layer with leaky ReLU predicts four values independently, the overall score plus relevance, clarity, and chaos. The network has 340 learned weights and biases. Training minimizes squared error with Adam over 56 epochs. Only the features, inference code, and trained weights ship to the browser.

This is a game rubric. It can miss clever paraphrases or reward keyword stuffing. The three subscores give clues about a result, and their arithmetic mean can differ from the learned overall score. The model cannot generate text or evaluate factual accuracy.
