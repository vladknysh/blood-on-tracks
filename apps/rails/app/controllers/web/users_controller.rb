class Web::UsersController < Web::BaseController
  def show
    @user = User.find_by!(username: params[:username])
    @posts = @user.posts.with_details.newest
  end
end
