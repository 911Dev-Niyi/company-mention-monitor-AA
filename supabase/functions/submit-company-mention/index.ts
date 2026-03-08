import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { companyName, requestor } = await req.json();

    if (!companyName || !requestor) {
      return new Response(
        JSON.stringify({ error: "Missing companyName or requestor" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabase = createClient(supabaseUrl, supabaseKey);

    if (!SUPABASE_URL || !SUPABASE_KEY) {
      console.error("Critical Error: Missing Supabase Environment Variables")
    }

    // Handle repeated submissions by checking if {companyName}, has been searched within the last 7 days
    const sevenDaysAgo = new Date(
      Date.now() - 7 * 24 * 60 * 60 * 1000,
    ).toISOString();

    const { data: cachedData } = await supabase
      .from("company_mentions")
      .select("*")
      .ilike("company_name", companyName)
      .eq("status", "Completed")
      .gte("updated_at", sevenDaysAgo)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (cachedData) {
      return new Response(
        JSON.stringify({ message: "Returned from cache", data: cachedData }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Create new 'Running' record
    const { data: newRecord, error: insertError } = await supabase
      .from("company_mentions")
      .insert({
        company_name: companyName,
        requestor: requestor,
        status: "Running",
      })
      .select()
      .single();

    if (insertError) throw insertError;

    // Trigger n8n Webhook
    const n8nWebhookUrl = Deno.env.get("N8N_WEBHOOK_URL");

    if (n8nWebhookUrl) {
      fetch(n8nWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recordId: newRecord.id,
          companyName: companyName,
        }),
      }).catch((err) => console.error("Failed to trigger n8n:", err));
    }

    // Respond immediately
    return new Response(
      JSON.stringify({ message: "Processing started", data: newRecord }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
