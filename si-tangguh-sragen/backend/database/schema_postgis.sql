-- SI-TANGGUH PostgreSQL + PostGIS Schema Blueprint
-- Enables spatial village boundary storage and versioned IKD-SP analytics

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS villages (
    village_id VARCHAR(32) PRIMARY KEY,
    village_name VARCHAR(120) NOT NULL,
    kecamatan VARCHAR(80) NOT NULL,
    administrative_code VARCHAR(16) UNIQUE NOT NULL,
    data_year INTEGER NOT NULL,
    geometry GEOMETRY(MultiPolygon, 4326),
    centroid GEOMETRY(Point, 4326),
    boundary_status VARCHAR(40) NOT NULL DEFAULT 'OFFICIAL_GEOJSON',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_villages_geom ON villages USING GIST (geometry);
CREATE INDEX IF NOT EXISTS idx_villages_kecamatan ON villages (kecamatan);

CREATE TABLE IF NOT EXISTS agricultural_indicators (
    id SERIAL PRIMARY KEY,
    village_id VARCHAR(32) NOT NULL REFERENCES villages(village_id),
    data_year INTEGER NOT NULL,
    dataset_version VARCHAR(40) NOT NULL,
    npk_het_idr_kg NUMERIC(12, 2) NOT NULL,
    npk_price_idr_kg NUMERIC(12, 2),
    commodity_price_idr_kg NUMERIC(12, 2),
    fertilizer_cost_idr_ha NUMERIC(14, 2),
    total_farming_cost_idr_ha NUMERIC(14, 2),
    agricultural_dependency_pct NUMERIC(6, 2),
    supply_access_time_min NUMERIC(8, 2),
    economic_capacity_score NUMERIC(8, 2),
    data_status VARCHAR(32) NOT NULL DEFAULT 'PROVISIONAL',
    UNIQUE (village_id, data_year, dataset_version)
);

CREATE TABLE IF NOT EXISTS ikd_sp_scores (
    id SERIAL PRIMARY KEY,
    village_id VARCHAR(32) NOT NULL REFERENCES villages(village_id),
    data_year INTEGER NOT NULL,
    dataset_version VARCHAR(40) NOT NULL,
    normalized_indicator_values JSONB NOT NULL,
    ahp_weights JSONB NOT NULL,
    ikd_sp_score NUMERIC(8, 5),
    vulnerability_category VARCHAR(24) NOT NULL,
    completeness_status VARCHAR(16) NOT NULL,
    missing_indicators JSONB NOT NULL DEFAULT '[]'::jsonb,
    computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (village_id, data_year, dataset_version)
);

CREATE TABLE IF NOT EXISTS interventions (
    intervention_id VARCHAR(32) PRIMARY KEY,
    intervention_name VARCHAR(200) NOT NULL,
    category VARCHAR(80) NOT NULL,
    target_village_id VARCHAR(32) REFERENCES villages(village_id),
    unit VARCHAR(64) NOT NULL,
    cost_per_unit_idr NUMERIC(14, 2),
    total_cost_idr NUMERIC(16, 2),
    expected_impact_score NUMERIC(10, 4),
    budget_year INTEGER NOT NULL,
    source_reference TEXT NOT NULL,
    cost_verification_status VARCHAR(32) NOT NULL
);

CREATE TABLE IF NOT EXISTS simulation_sessions (
    scenario_id VARCHAR(64) PRIMARY KEY,
    scenario_name VARCHAR(120) NOT NULL,
    npk_price_change_pct NUMERIC(8, 2) NOT NULL,
    commodity_price_change_pct NUMERIC(8, 2) NOT NULL,
    simulation_parameters JSONB NOT NULL,
    calculated_summary JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
