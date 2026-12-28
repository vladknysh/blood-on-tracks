require_relative "boot"

# The frameworks this app uses, as in `rails new --minimal`.
require "rails"
require "active_model/railtie"
require "active_record/railtie"
require "action_controller/railtie"
require "action_view/railtie"

Bundler.require(*Rails.groups)

module Feed
  class Application < Rails::Application
    config.load_defaults 8.1

    config.x.booted_at = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    config.x.jwt_secret = ENV["JWT_SECRET"]

    # The contract's form has no wrapper around fields with errors.
    config.action_view.field_error_proc = ->(html, _instance) { html }

    # Neither the pages nor the API use these: no cookies, sessions, file sends, uploads,
    # _method overrides, client IPs, request ids, CSP or conditional GETs, and no request log.
    [
      Rack::Sendfile,
      Rack::Runtime,
      Rack::MethodOverride,
      ActionDispatch::RequestId,
      ActionDispatch::RemoteIp,
      Rails::Rack::Logger,
      ActionDispatch::Cookies,
      ActionDispatch::Session::CookieStore,
      ActionDispatch::Flash,
      ActionDispatch::ContentSecurityPolicy::Middleware,
      Rack::ConditionalGet,
      Rack::ETag,
      Rack::TempfileReaper
    ].each { |middleware| config.middleware.delete middleware }
  end
end
