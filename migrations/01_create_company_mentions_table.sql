-- Create an ENUM for status to enforce allowed states
CREATE TYPE run_status AS ENUM ('Running', 'Completed', 'Failed');

-- Create main table
CREATE TABLE company_mentions (
    id UUID DEFAULT gen_random_UUID() PRIMARY KEY,
    company_name TEXT NOT NULL,
    requestor TEXT NOT NULL,
    status run_status NOT NULL DEFAULT 'Running',
    error_message TEXT,
    mentions_output JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create index for repeated subbmsisions check
CREATE INDEX idx_company_mentions_search ON company_mentions(company_name, updated_at DESC);