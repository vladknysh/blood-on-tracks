class Api::BaseController < ActionController::API
  include BearerAuthentication

  wrap_parameters false

  rescue_from StandardError do |error|
    logger.error(error.full_message)
    render_error("internal server error", :internal_server_error)
  end
  rescue_from(ActiveRecord::RecordNotFound) { render_error("post not found", :not_found) }
  rescue_from(ActionDispatch::Http::Parameters::ParseError) { render_error("malformed JSON body", :bad_request) }

  private

  def render_error(message, status)
    render json: { error: message }, status:
  end

  def require_valid_post_id
    id = params[:post_id] || params[:id]
    render_error("invalid post id", :bad_request) unless id.match?(/\A[1-9]\d*\z/)
  end
end
