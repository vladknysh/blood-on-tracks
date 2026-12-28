class Api::HealthController < Api::BaseController
  allow_unauthenticated_access

  def show
    ActiveRecord::Base.with_connection { |connection| connection.select_value("SELECT 1") }
    render json: { status: "ok", db: "ok", uptime_s: }
  rescue ActiveRecord::ActiveRecordError => error
    render json: { status: "degraded", db: "unreachable", error: error.message }, status: :service_unavailable
  end

  private

  def uptime_s
    (Process.clock_gettime(Process::CLOCK_MONOTONIC) - Rails.configuration.x.booted_at).to_i
  end
end
