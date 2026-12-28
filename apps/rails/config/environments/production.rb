Rails.application.configure do
  config.enable_reloading = false
  config.eager_load = true
  config.consider_all_requests_local = false

  # Nothing is cached between requests.
  config.action_controller.perform_caching = false

  # Serve public/feed.css from Rails: there is no web server in front.
  config.public_file_server.enabled = true

  # No request log: only warnings and errors reach STDOUT.
  config.logger = ActiveSupport::TaggedLogging.logger(STDOUT)
  config.log_level = :warn
  config.active_support.report_deprecations = false

  # Rails wants a secret in production, but this app signs and encrypts nothing with it.
  config.secret_key_base = ENV["SECRET_KEY_BASE"] || SecureRandom.hex(64)
end
