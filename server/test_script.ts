import { generateIdeaBatch, generateScript } from './src/services/claude';

async function test() {
  console.log("=== Testing Idea Generation ===");
  const ideas = await generateIdeaBatch("Science", "Deep Sea");
  console.log(JSON.stringify(ideas, null, 2));

  console.log("\n=== Testing Script Generation ===");
  const script = await generateScript("Why deep sea creatures look like aliens");
  console.log(JSON.stringify(script, null, 2));
}

test();
