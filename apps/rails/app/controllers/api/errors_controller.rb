class Api::ErrorsController < Api::BaseController
  allow_unauthenticated_access

  def not_found
    render_error("not found", :not_found)
  end
end
