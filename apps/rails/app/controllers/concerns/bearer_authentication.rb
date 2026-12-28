module BearerAuthentication
  extend ActiveSupport::Concern

  included do
    before_action :authenticate
    attr_reader :current_user_id, :current_username
  end

  class_methods do
    def allow_unauthenticated_access(**)
      skip_before_action(:authenticate, **)
    end
  end

  private

  def authenticate
    scheme, token = request.authorization.to_s.split(" ", 2)
    return render_error("missing bearer token", :unauthorized) unless scheme == "Bearer" && token

    payload, = JWT.decode(token, Rails.configuration.x.jwt_secret, true, algorithm: "HS256")
    return render_error("invalid token payload", :unauthorized) unless valid_payload?(payload)

    @current_user_id = payload["sub"].to_i
    @current_username = payload["username"]
  rescue JWT::DecodeError
    render_error("invalid or expired token", :unauthorized)
  end

  def valid_payload?(payload)
    payload["sub"].is_a?(String) && payload["sub"].match?(/\A[1-9]\d*\z/) && payload["username"].is_a?(String)
  end
end
