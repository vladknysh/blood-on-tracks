class Web::BaseController < ActionController::Base
  include HeaderForgeryProtection

  layout "application"

  rescue_from ActiveRecord::RecordNotFound, with: :render_not_found

  private

  def render_not_found
    render "web/errors/not_found", status: :not_found
  end
end
