class Web::ErrorsController < Web::BaseController
  skip_forgery_protection

  def not_found
    render_not_found
  end
end
