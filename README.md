# Fluna Take-Home: Asynchronous Company Mention Monitor

This repository contains an asynchronous, event-driven data pipeline that monitors real-time web mentions for climate tech companies using the Gemini 2.5 Flash API with Google Search Grounding. 

## Architecture & Design Decisions

1. **Decoupled Asynchronous Processing:** The Supabase Edge Function serves purely as an ingestion point. It instantly logs a `Running` state to the PostgreSQL database and returns a `200 OK` with a `recordId`. The heavy AI processing is offloaded to n8n via a webhook, preventing edge function timeouts.
2. **Intelligent Caching:** To optimize API usage, the Edge Function checks the database for a recent (last 24 hours) successful search for the requested company. If found, it skips the webhook and immediately returns the cached data, saving compute and API quota.
3. **Prompt-Forced JSON & Search Grounding:** The Gemini API restricts using structured JSON schemas simultaneously with the Google Search tool. I solved limitation by using prompt engineering to force a specific JSON output while successfully retrieving real-time grounding links.
4. **Data Reliability Scoring (Bonus 2):** A custom metric (`dataReliabilityScore` and `qualityReasoning`) was integrated into the AI prompt to evaluate the authority of the sources retrieved during the search.
5. **Robust Error Routing:** The n8n workflow includes a dedicated error-catching branch. If the Gemini API fails (e.g., rate limits, invalid keys), it safely parses the error and updates the Supabase record to `Failed` with a human-readable error message.

## n8n Workflow Canvas
<img width="1366" height="627" alt="fluna-take-home-n8nCanvas" src="https://github.com/user-attachments/assets/0e3a1635-e7cd-4548-9db2-db0ac0fe6e5b" />

## Setup Instructions

### 1. Database Setup (Supabase)
Run the SQL migration to create the `company_mentions` table and set up the schema.
1. Go to your Supabase project -> SQL Editor.
2. Copy the contents of `migrations/01_init.sql` and run it.

### 2. Workflow Import (n8n)
1. Open your n8n instance.
2. Click **Add Workflow** -> **Import from File**.
3. Select the `company-mention-monitor.json` file from this repository.
4. Open the **Call Gemini API** node and add your Google AI Studio API key in the Header (`x-goog-api-key`).
5. Open the **Update Supabase** nodes (both Success and Failed) and add your Supabase URL in the URL field, API Key  and Content-Type as application/json in the Headers.
6. Set the workflow to **Active** (or click "Listen for Test Event").

### 3. Edge Function Deployment
1. Install the Supabase CLI and login.
2. Navigate to the `supabase/functions/submit-company-mention` directory.
3. Set your n8n Webhook URL as a Supabase secret:
```bash
   supabase secrets set N8N_WEBHOOK_URL="[https://your-ngrok-url.app/webhook/company-mention](https://your-ngrok-url.app/webhook/company-mention)"

   Deploy the function:

supabase functions deploy submit-company-mention

```
## Triggering an End-to-End Run
You can trigger the pipeline using the following cURL command (replace the URL with your actual Supabase Edge Function URL):

``` bash
curl -X POST 'https://[YOUR_PROJECT_REF].supabase.co/functions/v1/submit-company-mention' \
-H 'Content-Type: application/json' \
-H 'Authorization: Bearer [YOUR_ANON_KEY]' \
-d '{
    "companyName": "Northvolt",
    "requestor": "your@email.com"
}'
```
Or With a Postman request as :
``` bash
POST : 'https://[YOUR_PROJECT_REF].supabase.co/functions/v1/submit-company-mention'

'{
    "companyName":"NorthVolt",
    "requestor":"your@email.com"
}'

```
## What I Would Do Differently With More Time
If I had more time to expand this pipeline for production, I would make three main improvements:

### 1 Database Webhooks instead of Edge Function HTTP calls: 
Instead of having the Edge Function send the webhook to n8n, I would configure Supabase Database Webhooks to trigger n8n whenever a new row is inserted with status: 'Running'. This creates a stronger event-driven architecture and ensures no webhooks are lost if the n8n server is momentarily down during the Edge Function execution.

### 2 Implement Retry Logic in n8n: 
I would add an n8n sub-workflow or loop to handle HTTP 429 (Rate Limit) errors from the Gemini API, implementing exponential backoff before routing the workflow to the Failed state.

### 3 Handling Large Data Sets (Pagination/Chunking): 

During testing with a popular company like "Tesla", the API returned a large number of mentions (33+). This made me realize that for companies with 200+ mentions, the pipeline could easily hit LLM output token limits or database payload limits. With more time, I would implement a pagination or chunking strategy, perhaps making iterative API calls to process search results in smaller batches before aggregating them into the final database update.
